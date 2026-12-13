//! 存量接口定义一次性回刷：升级后首次启动，把已落库的同步接口定义按
//! 快照重排为文档声明序——只改键序，语义零变化。
//!
//! 安全口径：
//! - 范围＝有当前代快照的服务、只处理同步接口（手工接口不碰）；
//! - 候选逐接口取：先待应用拉取的同名操作（部分应用的接口，其定义来自
//!   待应用拉取），再当前代快照；
//! - 重写闸＝候选与库内定义「规范化（对象键递归按名排序）后相等」——
//!   重写只改变键序；不相等的接口跳过（归一口径在版本间有漂移，留给
//!   将来的同步应用重写）；
//! - 读、比、写在同一事务内（与同步应用并发不互相覆盖）；
//! - 逐服务隔离：单服务失败记日志跳过，不影响其余服务；
//! - 完成标记落在库内（随备份整库恢复——恢复一份无标记的旧库后重跑）；
//!   整轮完成后写入，被退出打断不写，下次启动续跑（幂等）。
//!
//! 资源四问：拥有者＝应用启动装配（`AppState` 的 TaskRegistry 登记）；
//! 创建＝启动登记一次；释放＝完成即结束，退出随 `cancel_all` 取消；异常
//! ＝逐服务隔离，单服务事务回滚不留半截状态，取消不落标记下次续跑。

use sqlx::SqlitePool;
use tokio_util::sync::CancellationToken;

use crate::domain::endpoint::is_manual_identity;
use crate::domain::sync::model::{UnifiedDoc, UnifiedOperation};
use crate::domain::sync::normalize::normalize;
use crate::error::AppError;
use crate::infrastructure::{endpoint_repo, maintenance_flag_repo, service_repo, snapshot_repo};
use crate::services::sync_apply::expanded_definition;

/// 回刷完成标记名（`maintenance_flags` 主键）。
pub const BACKFILL_FLAG: &str = "definition_order_backfill";

/// 回刷完成事件（前端失效接口文档查询前缀的信号；载荷恒空对象）。
pub const BACKFILLED_EVENT: &str = "sync://definition-order-backfilled";

/// 整轮结果（任务体据此决定事件与日志；`PartialEq` 供测试断言）。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BackfillOutcome {
    /// 本轮执行了回刷并写标记（需通知前端失效文档查询）
    Completed,
    /// 完成标记已在（此前启动已跑过），本轮无事发生
    AlreadyDone,
    /// 被取消（未写标记，下次启动续跑）
    Cancelled,
}

/// 单服务回刷的计数（整轮完成日志的可观测面；只含计数与 service_id，
/// 不含任何定义内容）。
#[derive(Debug, Default, Clone, Copy)]
struct BackfillCounts {
    /// 相等闸通过并重写的接口数
    rewritten: usize,
    /// 候选与库内定义规范化不等（语义漂移）跳过的接口数
    skipped_semantics: usize,
    /// 库内定义损坏或候选展开失败跳过的接口数
    skipped_errors: usize,
}

impl BackfillCounts {
    fn add(&mut self, other: Self) {
        self.rewritten += other.rewritten;
        self.skipped_semantics += other.skipped_semantics;
        self.skipped_errors += other.skipped_errors;
    }
}

/// 对全部服务执行一次回刷。已带标记时幂等短路（无事发生）；被取消则不
/// 写标记（下次启动续跑）。
pub async fn backfill_all(
    pool: &SqlitePool,
    token: &CancellationToken,
) -> Result<BackfillOutcome, AppError> {
    // 幂等短路：完成标记已在（此前启动已跑过整轮）→ 本次启动什么都不做
    if maintenance_flag_repo::exists(pool, BACKFILL_FLAG).await? {
        return Ok(BackfillOutcome::AlreadyDone);
    }
    let services = service_repo::list_all(pool).await?;
    let mut totals = BackfillCounts::default();
    for service in &services {
        // 取消检查落在服务边界：单服务事务原子（全做或全不做），打断只会
        // 发生在服务之间，不产生半截状态
        if token.is_cancelled() {
            return Ok(BackfillOutcome::Cancelled);
        }
        // 逐服务隔离：单服务失败（快照解析失败等）记日志跳过，其余服务照常
        match backfill_service(pool, &service.id).await {
            Ok(counts) => totals.add(counts),
            Err(err) => {
                tracing::warn!(error = %err, service_id = %service.id, "definition reorder: service skipped")
            }
        }
    }
    // 服务清单耗尽后再验一次取消：与上一次检查之间可能已被打断
    if token.is_cancelled() {
        return Ok(BackfillOutcome::Cancelled);
    }
    maintenance_flag_repo::set(pool, BACKFILL_FLAG).await?;
    // 整轮完成留痕（收口核对面）：只报计数与规模，不含定义内容
    tracing::info!(
        rewritten = totals.rewritten,
        skipped_semantics = totals.skipped_semantics,
        skipped_errors = totals.skipped_errors,
        services = services.len(),
        "definition reorder round finished"
    );
    Ok(BackfillOutcome::Completed)
}

/// 单服务回刷：读（两代快照 + 接口行）、比（规范化相等闸）、写（只
/// `definition` 列）在同一事务内——与同步应用并发时不互相覆盖；失败即
/// 事务回滚，不留半截状态。返回逐接口计数。
async fn backfill_service(pool: &SqlitePool, service_id: &str) -> Result<BackfillCounts, AppError> {
    let mut tx = pool.begin().await?;
    // 无当前代快照＝无归一来源（手工服务与未同步过的服务天然跳过）
    let Some(current) = snapshot_repo::current(&mut *tx, service_id).await? else {
        return Ok(BackfillCounts::default());
    };
    let pending = snapshot_repo::pending_get(&mut *tx, service_id).await?;
    // 两代候选归一：当前代必有；待应用拉取有则一并归一。归一失败＝该服务
    // 整体跳过（返回 Err → 事务回滚），不在服务内逐接口降级——快照读不得
    // 的服务没有可信的候选来源
    let current_doc = normalize(&current.content)?;
    let pending_doc = match &pending {
        Some(fetch) => Some(normalize(&fetch.content)?),
        None => None,
    };
    let endpoints = endpoint_repo::list_by_service(&mut *tx, service_id).await?;
    let mut counts = BackfillCounts::default();
    for endpoint in endpoints {
        // 手工接口（UUID 身份）不在快照语义内，零触碰
        if is_manual_identity(&endpoint.key) {
            continue;
        }
        let Ok(stored) = serde_json::from_str::<serde_json::Value>(&endpoint.definition) else {
            tracing::warn!(service_id = %service_id, key = %endpoint.key, "definition reorder: corrupt definition skipped");
            counts.skipped_errors += 1;
            continue;
        };
        // 候选逐接口取：先待应用拉取的同名操作（部分应用的接口，其定义来
        // 自待应用拉取），再当前代快照
        let candidate = pending_doc
            .as_ref()
            .and_then(|doc| find_operation(doc, &endpoint.key))
            .or_else(|| find_operation(&current_doc, &endpoint.key));
        let Some(op) = candidate else {
            continue;
        };
        // 候选展开失败与「定义损坏」同口径：记日志跳过该接口，其余照常
        // （稳定键的方法恒七选之一，实际不可失败；降级仅为防御对称）
        let candidate_definition = match expanded_definition(op) {
            Ok(definition) => definition,
            Err(err) => {
                tracing::warn!(service_id = %service_id, key = %endpoint.key, error = %err, "definition reorder: expand failed, endpoint skipped");
                counts.skipped_errors += 1;
                continue;
            }
        };
        let candidate_json = serialize_definition(&candidate_definition)?;
        // 安全闸：规范化（对象键按名递归排序，properties / responses 按
        // 各自键面排序）后相等才重写——重写只允许改变键序；语义漂移的
        // 接口留给将来的同步应用重写
        if canonical_json(&candidate_json)? != canonical(&stored) {
            counts.skipped_semantics += 1;
            continue;
        }
        // 字节已同（已是声明序）不写——中断后续跑无写放大
        if endpoint.definition == candidate_json {
            continue;
        }
        endpoint_repo::update_definition_only(&mut *tx, service_id, &endpoint.key, &candidate_json)
            .await?;
        counts.rewritten += 1;
    }
    tx.commit().await?;
    Ok(counts)
}

fn find_operation<'a>(doc: &'a UnifiedDoc, key: &str) -> Option<&'a UnifiedOperation> {
    doc.operations.iter().find(|op| op.key == key)
}

/// 序列化为本服务写入库内的定义 JSON 形态（与 `expanded_definition` 展开
/// 同源；序列化失败按内部错误处理——Definition 是本 crate 强类型模型，
/// 无可失败的值形态）。
fn serialize_definition(
    definition: &crate::domain::endpoint::Definition,
) -> Result<String, AppError> {
    serde_json::to_string(definition).map_err(|err| {
        AppError::internal(format!("endpoint definition is not serializable: {err}"))
    })
}

/// 定义 JSON 文本 → 规范化形态（解析失败按内部错误处理——输入是本服务
/// 序列化或历史落库的合法 JSON）。
fn canonical_json(text: &str) -> Result<serde_json::Value, AppError> {
    let value: serde_json::Value = serde_json::from_str(text).map_err(|err| {
        AppError::internal(format!("endpoint definition is not valid json: {err}"))
    })?;
    Ok(canonical(&value))
}

/// 规范化：把定义 JSON 转成「顺序除外」的可比形态——对象键递归按名排序；
/// `properties`（[属性名, schema] 二元组数组）按属性名排序、`responses`
/// （UnifiedResponse 对象序列）按元素 status 排序——两者都是文档对象键序
/// 的载体（字母序时代落库为字母序、现候选为文档序，顺序必须除外）。
/// 参数与 required / 枚举等其余数组的顺序是文档数组序（两代一致），保留
/// 参与比较。
fn canonical(value: &serde_json::Value) -> serde_json::Value {
    use serde_json::Value;
    match value {
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            Value::Object(
                keys.into_iter()
                    .map(|k| {
                        let v = match k.as_str() {
                            "properties" => canonical_properties(&map[k]),
                            "responses" => canonical_responses(&map[k]),
                            _ => canonical(&map[k]),
                        };
                        (k.clone(), v)
                    })
                    .collect(),
            )
        }
        Value::Array(items) => Value::Array(items.iter().map(canonical).collect()),
        other => other.clone(),
    }
}

/// responses 数组规范化：按元素的 status 排序（同一 responses 内状态码
/// 唯一，排序后完全确定序）；status 缺失或形态异常按空串稳定排序——
/// 两端同口径，异常形态交给相等闸自然拒绝。元素内递归规范化。
fn canonical_responses(value: &serde_json::Value) -> serde_json::Value {
    use serde_json::Value;
    let Some(items) = value.as_array() else {
        return canonical(value);
    };
    let mut entries: Vec<Value> = items.iter().map(canonical).collect();
    entries.sort_by_key(|item| {
        item.get("status")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_owned()
    });
    Value::Array(entries)
}

/// properties 数组（[属性名, schema] 二元组序列）规范化：按属性名排序，
/// 元素内递归规范化。形态异常的元素（二元组结构不完整）按原样递归——
/// 两端来源都是本服务写入，异常形态交给相等闸自然拒绝。
fn canonical_properties(value: &serde_json::Value) -> serde_json::Value {
    use serde_json::Value;
    let Some(items) = value.as_array() else {
        return canonical(value);
    };
    let mut entries: Vec<(String, Value)> = items
        .iter()
        .map(|item| match (item.get(0), item.get(1)) {
            (Some(Value::String(name)), Some(schema)) => (name.clone(), canonical(schema)),
            _ => (String::new(), canonical(item)),
        })
        .collect();
    entries.sort_by(|a, b| a.0.cmp(&b.0));
    Value::Array(
        entries
            .into_iter()
            .map(|(name, schema)| Value::Array(vec![Value::String(name), schema]))
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::domain::sync::normalize::normalize;
    use crate::infrastructure::service_repo::test_support::seed_service_with_doc_url;
    use crate::infrastructure::workspace_repo::test_support as ws_support;
    use crate::services::backup::{self, PendingRestore};
    use crate::services::sync_apply::expanded_definition;
    use sqlx::SqlitePool;
    use std::path::{Path, PathBuf};

    const SERVICE: &str = "s1";
    const KEY_A: &str = "POST /users/{id}";
    const KEY_B: &str = "GET /orders/{id}";
    /// 手工接口身份（UUID 恒不含空格）
    const MANUAL_KEY: &str = "11111111-1111-4111-8111-111111111111";

    fn sha(payload: &str) -> String {
        use sha2::{Digest, Sha256};
        let mut h = Sha256::new();
        h.update(payload.as_bytes());
        format!("{:x}", h.finalize())
    }

    /// body properties 声明序（非字母序——保序归一的产出形态）。
    fn declaration_order_properties() -> &'static str {
        r#"{"name": {"type": "string", "description": "姓名"}, "age": {"type": "integer"}, "email": {"type": "string"}}"#
    }

    /// body properties 字母序（非保序时代的落库形态模拟）。
    fn alphabetical_order_properties() -> &'static str {
        r#"{"age": {"type": "integer"}, "email": {"type": "string"}, "name": {"type": "string", "description": "姓名"}}"#
    }

    /// 极简 Swagger 2.0：`POST /users/{id}`，body schema 的 properties 键序
    /// 由入参指定（声明序非字母序的 fixture 是本功能的动因）。
    fn swagger_users_post(properties_json: &str) -> String {
        format!(
            r#"{{"swagger": "2.0", "info": {{"title": "t", "version": "1"}}, "paths": {{"/users/{{id}}": {{"post": {{"tags": ["用户"], "summary": "更新用户", "parameters": [{{"name": "id", "in": "path", "type": "string", "required": true, "description": "用户标识"}}, {{"name": "body", "in": "body", "required": true, "schema": {{"type": "object", "properties": {properties_json}}}}}], "responses": {{"200": {{"description": "ok"}}}}}}}}}}}}"#
        )
    }

    /// `POST /users/{id}` 且 responses 对象键序非字母序（文档里依次为状态
    /// 码 200、default、404；按名排序时 default 落在末位）：responses 数组
    /// 与 body properties 同为文档序载体，双序漂移必须同轮回刷。
    fn swagger_users_post_multi_responses(properties_json: &str) -> String {
        format!(
            r#"{{"swagger": "2.0", "info": {{"title": "t", "version": "1"}}, "paths": {{"/users/{{id}}": {{"post": {{"tags": ["用户"], "summary": "更新用户", "parameters": [{{"name": "id", "in": "path", "type": "string", "required": true}}, {{"name": "body", "in": "body", "required": true, "schema": {{"type": "object", "properties": {properties_json}}}}}], "responses": {{"200": {{"description": "ok"}}, "default": {{"description": "兜底错误说明"}}, "404": {{"description": "资源不存在"}}}}}}}}}}}}"#
        )
    }

    /// 在 `POST /users/{id}` 之外追加 `GET /orders/{id}`（候选来源测试的
    /// 第二接口；只在当前代出现的键）。
    fn swagger_users_post_and_orders_get(properties_json: &str) -> String {
        format!(
            r#"{{"swagger": "2.0", "info": {{"title": "t", "version": "1"}}, "paths": {{"/orders/{{id}}": {{"get": {{"tags": ["订单"], "summary": "查订单", "parameters": [{{"name": "id", "in": "path", "type": "string", "required": true}}], "responses": {{"200": {{"description": "ok"}}}}}}}}, "/users/{{id}}": {{"post": {{"tags": ["用户"], "summary": "更新用户", "parameters": [{{"name": "id", "in": "path", "type": "string", "required": true}}, {{"name": "body", "in": "body", "required": true, "schema": {{"type": "object", "properties": {properties_json}}}}}], "responses": {{"200": {{"description": "ok"}}}}}}}}}}}}"#
        )
    }

    /// 经现归一链展开的目标定义（文档声明序形态的序列化字节串）。
    fn target_definition_json(content: &str, key: &str) -> String {
        let doc = normalize(content).expect("fixture must normalize");
        let op = doc
            .operations
            .iter()
            .find(|op| op.key == key)
            .expect("fixture must contain key");
        serde_json::to_string(&expanded_definition(op).expect("fixture must expand"))
            .expect("target definition must serialize")
    }

    /// 把 definition JSON 重排为按名序：对象键递归排序、properties 数组
    /// （[属性名, schema] 二元组）按属性名排序、responses 数组按元素
    /// status 排序——模拟「键序非文档声明序」的存量落库形态（与目标
    /// 语义相等、仅键序不同）。
    fn alphabetical_definition_json(target: &str) -> String {
        fn sort(value: &mut serde_json::Value, parent_key: Option<&str>) {
            match value {
                serde_json::Value::Object(map) => {
                    let mut entries: Vec<(String, serde_json::Value)> = map
                        .iter()
                        .map(|(k, v)| {
                            let mut v = v.clone();
                            sort(&mut v, Some(k));
                            (k.clone(), v)
                        })
                        .collect();
                    entries.sort_by(|a, b| a.0.cmp(&b.0));
                    *map = entries.into_iter().collect();
                }
                // properties 数组的元素顺序是键序语义面（其余数组的顺序是
                // 语义本身），按属性名排序
                serde_json::Value::Array(items) if parent_key == Some("properties") => {
                    let mut entries: Vec<(String, serde_json::Value)> = items
                        .iter()
                        .map(|item| {
                            let name = item
                                .get(0)
                                .and_then(|v| v.as_str())
                                .unwrap_or_default()
                                .to_string();
                            let mut schema =
                                item.get(1).cloned().unwrap_or(serde_json::Value::Null);
                            sort(&mut schema, None);
                            (name, schema)
                        })
                        .collect();
                    entries.sort_by(|a, b| a.0.cmp(&b.0));
                    *items = entries
                        .into_iter()
                        .map(|(name, schema)| {
                            serde_json::Value::Array(vec![serde_json::Value::String(name), schema])
                        })
                        .collect();
                }
                // responses 数组（UnifiedResponse 对象序列）按 status 排序：
                // 字母序时代 responses 对象键的落库形态（数字码 '0'..'9' <
                // 'd'，default 恒排数字之后）
                serde_json::Value::Array(items) if parent_key == Some("responses") => {
                    let mut entries: Vec<serde_json::Value> = items.iter().cloned().collect();
                    entries.sort_by_key(|item| {
                        item.get("status")
                            .and_then(|v| v.as_str())
                            .unwrap_or_default()
                            .to_owned()
                    });
                    entries.iter_mut().for_each(|item| sort(item, None));
                    *items = entries;
                }
                serde_json::Value::Array(items) => items.iter_mut().for_each(|v| sort(v, None)),
                _ => {}
            }
        }
        let mut value: serde_json::Value =
            serde_json::from_str(target).expect("target must be json");
        sort(&mut value, None);
        serde_json::to_string(&value).expect("reordered must serialize")
    }

    async fn memory_pool() -> SqlitePool {
        let pool = db::connect_in_memory().await;
        db::run_migrations(&pool).await.unwrap();
        pool
    }

    async fn seed_workspace_with_service(pool: &SqlitePool, workspace_id: &str, service_id: &str) {
        ws_support::seed_workspace(pool, workspace_id, "一").await;
        seed_service_with_doc_url(
            pool,
            service_id,
            workspace_id,
            "服务A",
            Some("http://127.0.0.1:1/doc"),
        )
        .await;
    }

    /// 播种当前代快照（原文整体存储）。
    async fn seed_current_generation(pool: &SqlitePool, service_id: &str, content: &str) {
        let mut conn = pool.acquire().await.unwrap();
        snapshot_repo::roll_forward(&mut conn, service_id, content, &sha(content))
            .await
            .unwrap();
    }

    /// 播种待应用拉取（不滚代）。
    async fn seed_pending_fetch(pool: &SqlitePool, service_id: &str, content: &str) {
        let mut conn = pool.acquire().await.unwrap();
        snapshot_repo::pending_upsert(&mut conn, service_id, content, &sha(content))
            .await
            .unwrap();
    }

    /// 直插同步接口行（旧序定义 + 可辨识的列值：title / badge / sort_order /
    /// created_at 供逐列不变断言）。
    async fn seed_sync_endpoint(
        pool: &SqlitePool,
        service_id: &str,
        key: &str,
        title: &str,
        definition_json: &str,
    ) {
        sqlx::query(
            "INSERT INTO endpoints (service_id, key, title, category_id, definition, created_at, badge, sort_order) \
             VALUES (?, ?, ?, NULL, ?, '2026-01-01T00:00:00.000Z', 'new', 7)",
        )
        .bind(service_id)
        .bind(key)
        .bind(title)
        .bind(definition_json)
        .execute(pool)
        .await
        .unwrap();
    }

    /// 直插手工接口行（瘦定义；UUID 身份）。
    async fn seed_manual_endpoint(pool: &SqlitePool, service_id: &str, title: &str) {
        sqlx::query(
            "INSERT INTO endpoints (service_id, key, title, category_id, definition, created_at, badge, sort_order) \
             VALUES (?, ?, ?, NULL, '{\"method\":\"GET\",\"path_template\":\"/manual\"}', \
             '2026-01-01T00:00:00.000Z', NULL, 3)",
        )
        .bind(service_id)
        .bind(MANUAL_KEY)
        .bind(title)
        .execute(pool)
        .await
        .unwrap();
    }

    /// 直插用户数据行（回刷的零触碰对象）。
    async fn seed_user_data(pool: &SqlitePool, service_id: &str, key: &str) {
        sqlx::query(
            "INSERT INTO endpoint_user_data (service_id, key, body, params, headers, updated_at) \
             VALUES (?, ?, '{\"kind\":\"json\",\"text\":\"{}\"}', '[{\"name\":\"id\",\"value\":\"1\"}]', \
             '[{\"name\":\"X-Token\",\"value\":\"abc\"}]', '2026-01-02T00:00:00.000Z')",
        )
        .bind(service_id)
        .bind(key)
        .execute(pool)
        .await
        .unwrap();
    }

    /// 读接口行全列（回刷后逐列比对）。
    async fn endpoint_row(
        pool: &SqlitePool,
        service_id: &str,
        key: &str,
    ) -> (String, String, Option<String>, Option<String>, i64, String) {
        sqlx::query_as::<_, (String, String, Option<String>, Option<String>, i64, String)>(
            "SELECT definition, title, category_id, badge, sort_order, created_at \
             FROM endpoints WHERE service_id = ? AND key = ?",
        )
        .bind(service_id)
        .bind(key)
        .fetch_one(pool)
        .await
        .unwrap()
    }

    /// 读用户数据行全列（不变式断言用）。
    async fn user_data_row(
        pool: &SqlitePool,
        service_id: &str,
        key: &str,
    ) -> (Option<String>, String, String, String) {
        sqlx::query_as::<_, (Option<String>, String, String, String)>(
            "SELECT body, params, headers, updated_at FROM endpoint_user_data \
             WHERE service_id = ? AND key = ?",
        )
        .bind(service_id)
        .bind(key)
        .fetch_one(pool)
        .await
        .unwrap()
    }

    async fn flag_exists(pool: &SqlitePool) -> bool {
        maintenance_flag_repo::exists(pool, BACKFILL_FLAG)
            .await
            .unwrap()
    }

    /// 文件库专用临时目录（恢复链路整库换文件，内存库不适用）；守卫随
    /// 作用域结束删除。连接池持有库文件期间（Windows 下文件被占用）删不
    /// 掉——使用方须先关池、再断言。
    struct TempDataDir(PathBuf);

    impl TempDataDir {
        fn new(tag: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "apilot2-definition-reorder-test-{}-{tag}",
                std::process::id()
            ));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).expect("temp dir must be creatable");
            Self(dir)
        }
    }

    impl std::ops::Deref for TempDataDir {
        type Target = Path;

        fn deref(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDataDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[tokio::test]
    async fn fixture_self_check_declaration_and_alphabetical_forms_differ() {
        let content = swagger_users_post(declaration_order_properties());
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        assert_ne!(target, old, "fixture 声明序与字母序形态必须有字节差");
        assert!(
            target.contains(r#""properties":[["name""#),
            "归一必须产出文档声明序（保序），实际：{target}"
        );
    }

    #[tokio::test]
    async fn rewrites_to_declaration_order_and_touches_no_other_column() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &old).await;
        seed_user_data(&pool, SERVICE, KEY_A).await;
        let user_before = user_data_row(&pool, SERVICE, KEY_A).await;

        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();

        assert_eq!(outcome, BackfillOutcome::Completed, "整轮应完成并写标记");
        let (definition, title, category_id, badge, sort_order, created_at) =
            endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(definition, target, "库内定义应重写为文档声明序");
        assert_eq!(title, "更新用户");
        assert_eq!(category_id, None);
        assert_eq!(badge.as_deref(), Some("new"));
        assert_eq!(sort_order, 7);
        assert_eq!(created_at, "2026-01-01T00:00:00.000Z");
        assert_eq!(user_data_row(&pool, SERVICE, KEY_A).await, user_before);
        assert!(flag_exists(&pool).await);
    }

    #[tokio::test]
    async fn skips_endpoint_when_semantics_differ() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        // 库内定义＝目标形态但某字段值被改写——与候选规范化不等，安全闸跳过
        let target = target_definition_json(&content, KEY_A);
        let tampered = target.replace(
            r#""description":"用户标识""#,
            r#""description":"被改写过的说明""#,
        );
        assert_ne!(tampered, target);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &tampered).await;

        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();

        assert_eq!(outcome, BackfillOutcome::Completed);
        let (definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(definition, tampered, "语义不等的接口必须原样保留");
    }

    #[tokio::test]
    async fn manual_endpoints_and_snapshotless_services_untouched() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        seed_workspace_with_service(&pool, "w2", "s2").await;
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        // s1：同步接口待重写 + 手工接口（不在任何快照里）
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &old).await;
        seed_manual_endpoint(&pool, SERVICE, "手工接口").await;
        // s2：同步接口但无快照——无归一来源，天然跳过
        seed_sync_endpoint(&pool, "s2", KEY_A, "更新用户", &old).await;

        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();

        assert_eq!(outcome, BackfillOutcome::Completed);
        let (sync_definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(sync_definition, target, "同步接口应重写");
        let (manual_definition, ..) = endpoint_row(&pool, SERVICE, MANUAL_KEY).await;
        assert_eq!(
            manual_definition, "{\"method\":\"GET\",\"path_template\":\"/manual\"}",
            "手工接口不碰"
        );
        let (snapshotless, ..) = endpoint_row(&pool, "s2", KEY_A).await;
        assert_eq!(snapshotless, old, "无快照服务无候选来源，保持原样");
    }

    #[tokio::test]
    async fn flag_prevents_second_run() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &old).await;

        assert_eq!(
            backfill_all(&pool, &CancellationToken::new())
                .await
                .unwrap(),
            BackfillOutcome::Completed
        );
        // 模拟「标记之后库内又被改回旧序」：再启动一轮不得重跑
        sqlx::query("UPDATE endpoints SET definition = ? WHERE service_id = ? AND key = ?")
            .bind(&old)
            .bind(SERVICE)
            .bind(KEY_A)
            .execute(&pool)
            .await
            .unwrap();

        assert_eq!(
            backfill_all(&pool, &CancellationToken::new())
                .await
                .unwrap(),
            BackfillOutcome::AlreadyDone,
            "已带标记的启动必须幂等短路"
        );
        let (definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(definition, old, "已带标记的启动必须幂等短路");
    }

    #[tokio::test]
    async fn cancel_skips_flag_and_next_run_completes() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &old).await;

        // 退出打断：不落标记、定义不动
        let cancelled = CancellationToken::new();
        cancelled.cancel();
        let outcome = backfill_all(&pool, &cancelled).await.unwrap();
        assert_eq!(
            outcome,
            BackfillOutcome::Cancelled,
            "被取消的整轮不得写标记"
        );
        assert!(!flag_exists(&pool).await);
        let (definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(definition, old, "被取消的轮次不得重写");

        // 下次启动续跑：完成、写标记、重写生效
        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();
        assert_eq!(outcome, BackfillOutcome::Completed);
        let (definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(definition, target);
        assert!(flag_exists(&pool).await);
    }

    #[tokio::test]
    async fn service_failure_isolated_and_round_still_completes() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        seed_workspace_with_service(&pool, "w2", "s2").await;
        // s1：快照是坏内容（入口页误当文档地址的归一失败面）→ 该服务整体跳过
        let broken = "<html>not a swagger document</html>";
        seed_current_generation(&pool, SERVICE, broken).await;
        seed_sync_endpoint(
            &pool,
            SERVICE,
            KEY_A,
            "更新用户",
            "{\"method\":\"POST\",\"path_template\":\"/users/{id}\"}",
        )
        .await;
        // s2：正常重写
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, "s2", &content).await;
        let target = target_definition_json(&content, KEY_A);
        seed_sync_endpoint(
            &pool,
            "s2",
            KEY_A,
            "更新用户",
            &alphabetical_definition_json(&target),
        )
        .await;

        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();

        assert_eq!(
            outcome,
            BackfillOutcome::Completed,
            "单服务失败不得打断整轮（标记照常写入）"
        );
        let (broken_service_definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(
            broken_service_definition, "{\"method\":\"POST\",\"path_template\":\"/users/{id}\"}",
            "归一失败的服务整体跳过"
        );
        let (healthy_definition, ..) = endpoint_row(&pool, "s2", KEY_A).await;
        assert_eq!(healthy_definition, target, "其余服务照常完成");
        assert!(flag_exists(&pool).await);
    }

    #[tokio::test]
    async fn rewrites_when_responses_order_differs() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        // responses 对象键序非字母序 + body properties 声明序：同一接口的两
        // 条文档序载体，任一漂移都不得挡住整接口的回刷
        let content = swagger_users_post_multi_responses(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        // 自检：目标 responses 数组是文档序（依次为 200、default、404），旧
        // 形态按 status 排序（default 在末位）与之字节不同
        let at = |needle: &str| target.find(needle).expect("needle must exist");
        assert!(
            at(r#""responses":[{"status":"200""#) < at(r#""status":"default""#)
                && at(r#""status":"default""#) < at(r#""status":"404""#),
            "目标 responses 数组必须是文档序，实际：{target}"
        );
        assert_ne!(target, old);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &old).await;

        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();
        assert_eq!(outcome, BackfillOutcome::Completed);

        let (definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(
            definition, target,
            "responses 键序漂移不得挡住回刷（body properties 随同接口一并重写）"
        );
    }

    #[tokio::test]
    async fn partial_apply_prefers_pending_then_current() {
        let pool = memory_pool().await;
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        // 当前代：KEY_A 的 properties 为字母序（上一代文档形态）；另有 KEY_B 只在此代
        let current = swagger_users_post_and_orders_get(alphabetical_order_properties());
        // 待应用拉取：KEY_A 的 properties 为声明序（新拉取；KEY_B 不在其中）
        let pending = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &current).await;
        seed_pending_fetch(&pool, SERVICE, &pending).await;

        // 库内形态：KEY_A 来自待应用拉取（部分应用已勾选），KEY_B 停在当前代
        let pending_target = target_definition_json(&pending, KEY_A);
        let current_target_b = target_definition_json(&current, KEY_B);
        seed_sync_endpoint(
            &pool,
            SERVICE,
            KEY_A,
            "更新用户",
            &alphabetical_definition_json(&pending_target),
        )
        .await;
        seed_sync_endpoint(
            &pool,
            SERVICE,
            KEY_B,
            "查订单",
            &alphabetical_definition_json(&current_target_b),
        )
        .await;

        let outcome = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();
        assert_eq!(outcome, BackfillOutcome::Completed);

        let (definition_a, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        assert_eq!(
            definition_a, pending_target,
            "部分应用的接口以待应用拉取为候选"
        );
        let (definition_b, ..) = endpoint_row(&pool, SERVICE, KEY_B).await;
        assert_eq!(definition_b, current_target_b, "其余接口以当前代为候选");
    }

    /// 恢复一份无完成标记的旧库（升级前导出的备份）后，下次启动回刷重跑：
    /// 标记随备份时点的库走、不从当前库搬回——当前库已回刷完成（有标记），
    /// 恢复后库内是旧序定义且无标记，再跑一轮重写生效。
    ///
    /// 观察值先取齐、关库后再断言：断言失败提前退出时库文件句柄已释放，
    /// 临时目录守卫才清得干净。
    #[tokio::test]
    async fn restoring_database_without_flag_reruns_backfill() {
        let dir = TempDataDir::new("restore-rerun");
        let pool = db::init_headless(&dir).await.expect("file db must open");
        seed_workspace_with_service(&pool, "w1", SERVICE).await;
        let content = swagger_users_post(declaration_order_properties());
        seed_current_generation(&pool, SERVICE, &content).await;
        let target = target_definition_json(&content, KEY_A);
        let old = alphabetical_definition_json(&target);
        seed_sync_endpoint(&pool, SERVICE, KEY_A, "更新用户", &old).await;
        // 备份时点＝升级前的库：旧序定义、无完成标记
        let zip = dir.join("backup.zip");
        backup::export(&pool, &zip)
            .await
            .expect("backup must export");

        // 当前库继续演化到「升级后已回刷」
        let first_run = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();
        let first_run_flag = flag_exists(&pool).await;
        pool.close().await;

        // 重启生效恢复：主库换成备份库，易失三表从旧库搬回
        backup::restore(&zip, &dir)
            .await
            .expect("backup must restore");
        let pending = backup::apply_pending_before_open(&dir).await;
        let pool = db::init_gui(&dir).await.expect("restored db must open");
        backup::carry_volatile_back(&pool, &dir)
            .await
            .expect("volatile carryover must finish");

        // 恢复后＝备份时点；随后是下次启动的回刷与再下一次的幂等短路
        let (restored_definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        let restored_flag = flag_exists(&pool).await;
        let rerun = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();
        let (rerun_definition, ..) = endpoint_row(&pool, SERVICE, KEY_A).await;
        let rerun_flag = flag_exists(&pool).await;
        let third_run = backfill_all(&pool, &CancellationToken::new())
            .await
            .unwrap();
        pool.close().await;

        assert_eq!(first_run, BackfillOutcome::Completed);
        assert!(first_run_flag);
        assert!(matches!(pending, PendingRestore::Applied));
        assert_eq!(restored_definition, old, "恢复后库内是备份时点的旧序定义");
        assert!(!restored_flag, "完成标记不得从当前库搬回");
        assert_eq!(
            rerun,
            BackfillOutcome::Completed,
            "恢复无标记的旧库后回刷必须重跑"
        );
        assert_eq!(rerun_definition, target, "重跑后库内定义重写为文档声明序");
        assert!(rerun_flag);
        assert_eq!(third_run, BackfillOutcome::AlreadyDone);
    }
}
