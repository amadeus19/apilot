-- 一次性维护任务的库内完成标记表：标记在整轮维护完成后写入，应用启动
-- 时据此短路不再重跑。不进 settings 表——该表全量灌缓存并随启动载荷下
-- 发，且有键数上限。标记随整库备份与恢复走：恢复一份无标记的旧库（如
-- 升级前的备份）后标记消失，维护任务在下次启动重跑。
CREATE TABLE maintenance_flags (
  name    TEXT PRIMARY KEY,
  done_at TEXT NOT NULL
);
