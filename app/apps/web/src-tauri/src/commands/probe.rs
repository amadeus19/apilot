//! 可达性探测 IPC 命令（probe.*）：状态快照与手动全量刷新。
//!
//! 探测状态进程内存态（不落库），UI 消费口径＝初始 `probe.list` 快照＋
//! 之后全程 `probe://status` 事件（不轮询）。手动刷新入口＝全量刷新
//! （接口树底部计数行）；同步拉取完成、手动建 / 改服务后的联动重探在
//! 服务层 `refresh_in_background` 接续（不经 IPC）。

use std::sync::Arc;

use sqlx::SqlitePool;
use tauri::State;

use crate::AppState;
use crate::error::AppError;
use crate::infrastructure::service_repo;
use crate::services::probe::{ProbeService, ProbeState};
use crate::tasks::TaskRegistry;

/// probe.list：全部已记录的探测状态快照（未记录的服务＝未知，前端兜底）。
#[tauri::command(rename = "probe.list")]
pub async fn probe_list(state: State<'_, AppState>) -> Result<Vec<ProbeState>, AppError> {
    Ok(state.probe.snapshot())
}

/// probe.refresh_all：手动全量刷新（接口树底部计数行入口）。批量面走
/// TaskRegistry 原子占用；状态经 `probe://status` 事件回流，本命令
/// fire-and-forget 不等待全量完成。上一次全量刷新仍在途时静默吸收
/// （在途轮即将回流全部状态，再触发无增益）；已完成未清理的同键残留
/// 在占用时直接覆盖（任务完成后条目不自动移除——不覆盖则第二次全量
/// 刷新被 TASK_KEY_EXISTS 永久拒绝，入口表现成「只能点一次」）。
#[tauri::command(rename = "probe.refresh_all")]
pub async fn probe_refresh_all(state: State<'_, AppState>) -> Result<(), AppError> {
    let db = state.db.as_ref().map_err(Clone::clone)?;
    spawn_refresh_all(&state.probe, &state.tasks, &db.pool).await
}

/// 全量刷新的登记核心（脱离 Tauri State 可测）：池 / 探测服务 / 登记处
/// 由调用方传入。服务清单查询在任务体内执行（与联动重探
/// `refresh_in_background` 把服务读取放在任务体内同口径）——同键在途
/// 登记被吸收时不再白查一次库；清单查询失败只记日志（可达性是尽力
/// 事实，入口不因此报错）。
async fn spawn_refresh_all(
    probe: &Arc<ProbeService>,
    registry: &TaskRegistry,
    pool: &SqlitePool,
) -> Result<(), AppError> {
    let key = crate::tasks::PROBE_REFRESH_ALL_TASK_KEY;
    let probe = probe.clone();
    let pool = pool.clone();
    // 原子占用：同键在途静默吸收，登记失败保留既有吞错语义（在途或
    // shutdown 拒绝均不影响入口返回），debug 日志留排查线索
    if let Err(err) = registry.spawn_or_replace(key, |token| async move {
        match service_repo::list_all(&pool).await {
            Ok(services) => {
                probe.probe_all(&pool, services, &token).await;
            }
            Err(err) => {
                tracing::warn!(error = %err, "probe refresh_all service list failed")
            }
        }
    }) {
        tracing::debug!(key, code = %err.code, "probe refresh_all spawn rejected");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use crate::infrastructure::service_repo::test_support as service_support;
    use crate::infrastructure::workspace_repo::test_support as ws_support;
    use crate::services::probe::ProbeStatus;
    use std::time::Duration;

    async fn memory_pool() -> SqlitePool {
        let pool = db::connect_in_memory().await;
        db::run_migrations(&pool).await.unwrap();
        pool
    }

    /// 等待登记表空闲（任务全部退出），超时即断言失败。
    async fn wait_idle(registry: &TaskRegistry, timeout: Duration) {
        let deadline = tokio::time::Instant::now() + timeout;
        while registry.active_count() > 0 {
            assert!(
                tokio::time::Instant::now() < deadline,
                "task did not finish in time"
            );
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }

    /// 挂起服务器：accept 后读到 EOF 前持续丢弃请求字节、永不回包（探测
    /// 挂起中，任务稳定在途）。
    async fn spawn_hanging_server() -> (std::net::SocketAddr, tokio::task::JoinHandle<()>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            loop {
                let Ok((mut socket, _)) = listener.accept().await else {
                    break;
                };
                tokio::spawn(async move {
                    use tokio::io::AsyncReadExt;
                    let mut buf = [0u8; 1024];
                    // 读到 EOF 前持续丢弃请求字节：连接保持打开且永不写
                    // 任何 HTTP 响应（单次 read 返回会让连接随任务结束
                    // 关闭，探测将收到中断而非挂起）
                    loop {
                        match socket.read(&mut buf).await {
                            Ok(0) | Err(_) => break,
                            Ok(_) => {}
                        }
                    }
                });
            }
        });
        (addr, server)
    }

    /// 在途触发不执行服务列表查询：首次触发以工作池登记、探测挂起中任务
    /// 稳定在途；换已关闭的池再触发——登记路径若仍有清单查询，对已关闭
    /// 池的查询会立即失败并使本调用返回 Err，成功返回即证明查询已不在
    /// 登记路径（在途轮被吸收，活跃数不涨）。
    #[tokio::test]
    async fn in_flight_refresh_all_absorbs_without_list_query() {
        let pool = memory_pool().await;
        ws_support::seed_workspace(&pool, "w1", "一").await;
        let (addr, server) = spawn_hanging_server().await;
        service_support::seed_service_with_doc_url(
            &pool,
            "s1",
            "w1",
            "服务A",
            Some(&format!("http://{addr}/doc")),
        )
        .await;
        let probe = Arc::new(ProbeService::new());
        let registry = TaskRegistry::new();
        spawn_refresh_all(&probe, &registry, &pool).await.unwrap();
        let key = crate::tasks::PROBE_REFRESH_ALL_TASK_KEY;
        assert!(registry.is_running(&key), "登记后任务应在途");
        // 等探测进入挂起段：状态表出现该服务即已越过清单查询与地址解析，
        // 此后任务不再触碰池
        let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
        while probe.snapshot().iter().all(|s| s.service_id != "s1") {
            assert!(tokio::time::Instant::now() < deadline, "探测应进入在途段");
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        // 换已关闭的池再触发：在途被吸收、入口仍返回成功
        let closed = memory_pool().await;
        closed.close().await;
        spawn_refresh_all(&probe, &registry, &closed).await.unwrap();
        assert_eq!(registry.active_count(), 1, "在途同键不得重复登记");

        // 取消链生效：探测终止回「未知」（不产「不可达」误报），探测
        // 结果口径与联动重探一致
        registry.cancel_all();
        wait_idle(&registry, Duration::from_secs(5)).await;
        assert_eq!(probe.snapshot()[0].status, ProbeStatus::Unknown);
        server.abort();
    }

    /// 正常触发（无在途同键任务）：清单查询在任务体内执行，清单内每个
    /// 服务都起探并跑到终态——端口 1 无监听，连接失败的终态为「不可达」。
    #[tokio::test]
    async fn refresh_all_probes_every_listed_service_to_terminal_state() {
        let pool = memory_pool().await;
        ws_support::seed_workspace(&pool, "w1", "一").await;
        for id in ["s1", "s2"] {
            service_support::seed_service_with_doc_url(
                &pool,
                id,
                "w1",
                "服务",
                Some("http://127.0.0.1:1/doc"),
            )
            .await;
        }
        let probe = Arc::new(ProbeService::new());
        let registry = TaskRegistry::new();
        spawn_refresh_all(&probe, &registry, &pool).await.unwrap();

        wait_idle(&registry, Duration::from_secs(10)).await;
        let mut snapshot = probe.snapshot();
        snapshot.sort_by(|a, b| a.service_id.cmp(&b.service_id));
        let probed: Vec<&str> = snapshot.iter().map(|s| s.service_id.as_str()).collect();
        assert_eq!(probed, ["s1", "s2"], "清单内的每个服务都应起探");
        assert!(
            snapshot
                .iter()
                .all(|s| s.status == ProbeStatus::Unreachable),
            "探测应跑到终态且结果口径不变（连接失败＝不可达）"
        );
    }

    /// 服务清单查询失败只记日志：登记路径不查库（已关闭的池上登记仍成功
    /// 返回），清单查询发生在任务体内，入口不因清单失败报错。
    #[tokio::test]
    async fn refresh_all_list_query_failure_in_task_body_is_swallowed() {
        let probe = Arc::new(ProbeService::new());
        let registry = TaskRegistry::new();
        let pool = memory_pool().await;
        pool.close().await;
        spawn_refresh_all(&probe, &registry, &pool).await.unwrap();
        assert!(
            registry.is_running(crate::tasks::PROBE_REFRESH_ALL_TASK_KEY),
            "登记路径不查库：池已关闭仍登记成功"
        );
        registry.cancel_all();
        wait_idle(&registry, Duration::from_secs(5)).await;
    }
}
