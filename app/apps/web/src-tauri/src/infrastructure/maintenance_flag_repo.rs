//! 一次性维护标记 repo：需要「全程只跑一次」的维护任务（如存量数据回刷）
//! 用库内标记保证幂等。
//!
//! 标记随库走——备份整库恢复后按恢复的那份库判定（恢复一份无标记的旧库，
//! 对应任务重跑）；不进 `settings` 表（该表全量灌缓存并随启动载荷下发，
//! 且有键数上限）。标记在任务整轮完成后写入；被打断不写，下次启动续跑。

use sqlx::{Executor, Sqlite};

use crate::error::AppError;

/// 一次性维护标记是否已存在（无行＝未完成）。
pub async fn exists(
    conn: impl Executor<'_, Database = Sqlite>,
    name: &str,
) -> Result<bool, AppError> {
    let row: Option<(String,)> =
        sqlx::query_as("SELECT name FROM maintenance_flags WHERE name = ?")
            .bind(name)
            .fetch_optional(conn)
            .await?;
    Ok(row.is_some())
}

/// 写一次性维护标记（幂等覆盖；done_at 由本函数盖戳）。
pub async fn set(conn: impl Executor<'_, Database = Sqlite>, name: &str) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO maintenance_flags (name, done_at) VALUES (?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) \
         ON CONFLICT(name) DO UPDATE SET done_at = excluded.done_at",
    )
    .bind(name)
    .execute(conn)
    .await?;
    Ok(())
}
