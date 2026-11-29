//! `apilot project` 命令组：工作空间概要与清单（缺省＝当前工作空间，
//! `--workspace` 可指定目标空间）。工作空间是逻辑容器——无 path 字段；
//! environments 是目标工作空间的变量分类计数（全局分类不归属任何
//! 工作空间，不计入）；workflows 为本空间工作流实数。清单输出的条目
//! 字段集即契约：工作空间级认证配置（带凭据）不进入 CLI 输出。

use clap::Args;
use clap::Subcommand;
use serde::Serialize;

use super::output::Output;
use crate::app_context::AppContext;
use crate::error::AppError;
use crate::infrastructure::endpoint_repo;
use crate::infrastructure::variable_repo;
use crate::infrastructure::workflow_repo;
use crate::services::workspace;

#[derive(Debug, Args)]
pub(crate) struct ProjectCommand {
    #[command(subcommand)]
    pub(super) command: ProjectSub,
}

#[derive(Debug, Subcommand)]
pub(super) enum ProjectSub {
    /// 输出当前工作空间概要（名称、BaseUrl、实体计数）
    Info,
    /// 输出全部工作空间清单（当前空间带标记）
    List,
}

/// `project info` 的 data 值（JSON 形态即契约）。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProjectInfo {
    pub name: String,
    pub base_url: Option<String>,
    pub apis: i64,
    pub workflows: i64,
    pub environments: i64,
}

/// `apilot project info`：解析目标工作空间（缺省＝当前）→ 概要输出。
pub(crate) async fn info(ctx: &AppContext, out: &Output, ws: Option<&str>) -> Result<(), AppError> {
    let workspace = super::resolve_workspace(ctx, ws).await?;
    let apis = endpoint_repo::count_by_workspace(&ctx.db.pool, &workspace.id).await?;
    let workflows = workflow_repo::count_by_workspace(&ctx.db.pool, &workspace.id).await?;
    let environments =
        variable_repo::count_workspace_categories(&ctx.db.pool, &workspace.id).await?;
    let info = ProjectInfo {
        name: workspace.name.clone(),
        base_url: workspace.base_url.clone(),
        apis,
        workflows,
        environments,
    };
    let entries = [
        ("name", info.name.clone()),
        (
            "base_url",
            info.base_url.clone().unwrap_or_else(|| "null".into()),
        ),
        ("apis", info.apis.to_string()),
        ("workflows", info.workflows.to_string()),
        ("environments", info.environments.to_string()),
    ];
    out.success_kv(&info, &entries);
    Ok(())
}

/// `project list` 的 data 条目（JSON 形态即契约）：清单四字段之外不带
/// 任何工作空间级认证配置。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProjectListItem {
    pub id: String,
    pub name: String,
    pub base_url: Option<String>,
    pub is_current: bool,
}

/// `project list` 的 data 值（JSON 形态即契约）。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProjectList {
    pub items: Vec<ProjectListItem>,
    pub current_id: Option<String>,
}

/// 清单投影：`WorkspaceListDto` → CLI 输出结构（`ProjectList`）。`auth`
/// （认证配置 JSON，带凭据）在此被丢弃——直接序列化 DTO 会把凭据带出
/// 进程，本函数是唯一通道；输出顺序沿用 repo 排序序（sort_order）。
fn to_project_list(dto: workspace::WorkspaceListDto) -> ProjectList {
    ProjectList {
        items: dto
            .items
            .into_iter()
            .map(|item| ProjectListItem {
                id: item.id,
                name: item.name,
                base_url: item.base_url,
                is_current: item.is_current,
            })
            .collect(),
        current_id: dto.current_id,
    }
}

/// `apilot project list`：全部工作空间清单（id、名称、BaseUrl、是否当前）。
/// 目标空间解析照走公共口径——`--workspace` 不匹配报既有用法错误；清单
/// 内容与「是否当前」标记不随 `--workspace` 变化（标记的是应用的当前空间）。
pub(crate) async fn list(ctx: &AppContext, out: &Output, ws: Option<&str>) -> Result<(), AppError> {
    super::resolve_workspace(ctx, ws).await?;
    let dto = workspace::list(&ctx.db.pool, &ctx.db.cache).await?;
    let list = to_project_list(dto);
    let rows: Vec<Vec<String>> = list
        .items
        .iter()
        .map(|item| {
            vec![
                item.id.clone(),
                item.name.clone(),
                item.base_url.clone().unwrap_or_else(|| "null".into()),
                if item.is_current {
                    "*".to_owned()
                } else {
                    String::new()
                },
            ]
        })
        .collect();
    out.success_table(&list, &["ID", "NAME", "BASE_URL", "CURRENT"], &rows);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 测试专用临时目录（不引 tempfile 依赖，stdlib 组合即可）。
    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "apilot2-cli-project-test-{}-{tag}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[tokio::test]
    async fn info_counts_endpoints_and_environments_across_services() {
        let dir = temp_dir("counts");
        let ctx = AppContext::new(dir.clone()).await.unwrap();
        let pool = &ctx.db.pool;
        let (ws,): (String,) = sqlx::query_as("SELECT id FROM workspaces LIMIT 1")
            .fetch_one(pool)
            .await
            .unwrap();
        crate::infrastructure::service_repo::test_support::seed_service(pool, "s1", &ws, "服务A")
            .await;
        crate::infrastructure::service_repo::test_support::seed_service(pool, "s2", &ws, "服务B")
            .await;
        crate::infrastructure::endpoint_repo::test_support::seed_endpoint(pool, "s1", "e1", "一")
            .await;
        crate::infrastructure::endpoint_repo::test_support::seed_endpoint(pool, "s2", "e2", "二")
            .await;
        // 变量分类：两个空间分类＋一个全局行（全局不计入工作空间计数）
        crate::infrastructure::variable_repo::test_support::seed_category(pool, "vc1", &ws, "开发")
            .await;
        crate::infrastructure::variable_repo::test_support::seed_category(pool, "vc2", &ws, "测试")
            .await;
        crate::infrastructure::variable_repo::test_support::seed_global_category(
            pool, "g1", "全局",
        )
        .await;

        let workspace = crate::cli::resolve_workspace(&ctx, None).await.unwrap();
        assert_eq!(workspace.name, "默认工作空间");
        assert_eq!(workspace.base_url, None);
        assert_eq!(
            endpoint_repo::count_by_workspace(pool, &workspace.id)
                .await
                .unwrap(),
            2
        );
        assert_eq!(
            variable_repo::count_workspace_categories(pool, &workspace.id)
                .await
                .unwrap(),
            2,
            "environments＝本空间变量分类实数（全局行不计入）"
        );
        // workflows 计数实数（工作流随建随计）
        assert_eq!(
            workflow_repo::count_by_workspace(pool, &workspace.id)
                .await
                .unwrap(),
            0
        );
        crate::services::workflow::create(pool, &workspace.id, "链")
            .await
            .unwrap();
        assert_eq!(
            workflow_repo::count_by_workspace(pool, &workspace.id)
                .await
                .unwrap(),
            1
        );

        ctx.db.pool.close().await;
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// 清单投影：条目按 repo 排序序（默认空间在首位）；「是否当前」标记
    /// 归应用的当前空间；序列化后条目键集恰为四字段——工作空间级认证
    /// 配置（带凭据）不进入输出。
    #[tokio::test]
    async fn list_projection_drops_auth_and_keeps_repo_order() {
        let dir = temp_dir("list-projection");
        let ctx = AppContext::new(dir.clone()).await.unwrap();
        let pool = &ctx.db.pool;
        let auth = r#"{"type":"bearer","token":"ws-secret-token"}"#;
        let second = workspace::create(pool, &ctx.db.cache, "凭据空间", None, Some(auth))
            .await
            .unwrap();

        let list = to_project_list(workspace::list(pool, &ctx.db.cache).await.unwrap());
        assert_eq!(list.items.len(), 2, "默认空间＋新建空间");
        assert_eq!(list.items[0].name, "默认工作空间", "repo 序首位在前");
        assert_eq!(list.items[1].id, second.id);
        assert!(list.items[0].is_current, "当前标记落应用的当前空间");
        assert!(!list.items[1].is_current, "新建不自动切换");
        assert_eq!(list.current_id, Some(list.items[0].id.clone()));

        let value = serde_json::to_value(&list).unwrap();
        let item_keys: std::collections::BTreeSet<&str> =
            ["baseUrl", "id", "isCurrent", "name"].into_iter().collect();
        let top_keys: std::collections::BTreeSet<&str> =
            ["currentId", "items"].into_iter().collect();
        assert_eq!(
            value
                .as_object()
                .unwrap()
                .keys()
                .map(String::as_str)
                .collect::<std::collections::BTreeSet<_>>(),
            top_keys,
            "data 顶层键集即契约"
        );
        for item in value["items"].as_array().unwrap() {
            assert_eq!(
                item.as_object()
                    .unwrap()
                    .keys()
                    .map(String::as_str)
                    .collect::<std::collections::BTreeSet<_>>(),
                item_keys,
                "条目键集恰为四字段，认证配置不进入输出: {item}"
            );
        }

        ctx.db.pool.close().await;
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// `--workspace` 解析失败＝既有用法错误：`INVALID_ARGUMENT`（exit 2），
    /// 清单不输出。
    #[tokio::test]
    async fn list_rejects_unknown_workspace_reference() {
        let dir = temp_dir("list-ws-missing");
        let ctx = AppContext::new(dir.clone()).await.unwrap();
        let out = Output::new(true, false);
        let err = list(&ctx, &out, Some("不存在的空间")).await.unwrap_err();
        assert_eq!(err.code, crate::error::codes::INVALID_ARGUMENT);
        assert_eq!(crate::cli::error::exit_code_for(&err.code), 2);

        ctx.db.pool.close().await;
        let _ = std::fs::remove_dir_all(&dir);
    }
}
