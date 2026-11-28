/**
 * 下载进度派生（纯函数）：速度差分与指数平滑、百分比、剩余时间档位。
 * 输入全部来自进度事件（`update://download-progress`）与当前 store 值，
 * 不触副作用；文案档位结构化返回，插值由视图层 t() 完成。
 */

/** 单个进度事件样本（差分基准） */
export interface ProgressSample {
  /** 已接收字节 */
  received: number
  /** 事件到达时刻（ms，只用差值） */
  at: number
}

/** 速度平滑系数：瞬时速度与旧速度的混合权重（新样本占 0.4） */
const SPEED_SMOOTHING = 0.4
/** 参与差分的最小事件间隔（ms）：间隔过近的两次发射差分噪声大，跳过速度更新 */
const SPEED_MIN_INTERVAL_MS = 100

/**
 * 按事件差分计算瞬时速度并与旧速度做指数平滑（字节 / 秒）。
 * 返回 null 表示本样本不适合更新速度，调用方保持原值：
 * - 首个样本（无差分基准）；
 * - 与上次样本间隔 < 100ms（限频边界与收尾一发相邻，差分噪声大）；
 * - received 回退（重连 / 重试后从更小的字节继续）。
 */
export function smoothedSpeed(
  last: ProgressSample | null,
  prevSpeed: number,
  sample: ProgressSample,
): number | null {
  if (last === null) return null
  if (sample.received < last.received) return null
  const dt = sample.at - last.at
  if (dt < SPEED_MIN_INTERVAL_MS) return null
  const instant = ((sample.received - last.received) / dt) * 1000
  return prevSpeed + (instant - prevSpeed) * SPEED_SMOOTHING
}

/** 下载百分比（0–100 下取整）；total 未知（0）时按 0 处理 */
export function percentOf(received: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.floor((received / total) * 100))
}

/** 剩余时间的呈现档位（停滞不显示；不足 2 秒读作即将完成） */
export type EtaPresentation =
  | { kind: 'hidden' }
  | { kind: 'soon' }
  | { kind: 'seconds'; seconds: number }
  | { kind: 'minutes'; minutes: number }

/**
 * 剩余时间：按 (total - received) / speed 估算并取整到秒或分钟。
 * speed <= 0（停滞 / 连接中 / 无数据）隐藏；剩余 < 2 秒给「即将完成」档。
 */
export function etaPresentation(received: number, total: number, speed: number): EtaPresentation {
  if (speed <= 0 || total <= 0 || received >= total) return { kind: 'hidden' }
  const seconds = (total - received) / speed
  if (seconds < 2) return { kind: 'soon' }
  if (seconds < 60) return { kind: 'seconds', seconds: Math.ceil(seconds) }
  return { kind: 'minutes', minutes: Math.ceil(seconds / 60) }
}
