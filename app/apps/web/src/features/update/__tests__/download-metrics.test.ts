import { describe, expect, it } from 'vitest'

import { etaPresentation, percentOf, smoothedSpeed } from '../download-metrics'

/**
 * 进度派生纯函数：速度差分与平滑（含首样本、间隔过近、回退）、
 * 百分比边界、剩余时间四档（停滞 / 即将完成 / 秒 / 分钟）。
 */
describe('download-metrics（下载进度派生）', () => {
  describe('smoothedSpeed（差分速度 + 指数平滑）', () => {
    it('首个样本无差分基准：返回 null 保持原速度', () => {
      expect(smoothedSpeed(null, 0, { received: 1024, at: 1000 })).toBeNull()
    })

    it('按 Δbytes / Δt 差分并与旧速度按 0.4 权重混合', () => {
      // 瞬时速度 = (1_000_000-600_000) B / 2s = 200_000 B/s；与旧速 100_000 混合 → 140_000
      const speed = smoothedSpeed({ received: 600_000, at: 1_000 }, 100_000, {
        received: 1_000_000,
        at: 3_000,
      })
      expect(speed).toBeCloseTo(140_000)
    })

    it('间隔不足 100ms：返回 null（收尾一发与限频相邻，差分噪声大）', () => {
      const speed = smoothedSpeed({ received: 600_000, at: 1_000 }, 100_000, {
        received: 640_000,
        at: 1_050,
      })
      expect(speed).toBeNull()
    })

    it('received 回退（重连 / 重试）：返回 null 保持原速度', () => {
      const speed = smoothedSpeed({ received: 600_000, at: 1_000 }, 100_000, {
        received: 500_000,
        at: 2_000,
      })
      expect(speed).toBeNull()
    })
  })

  describe('percentOf（百分比）', () => {
    it('下取整到 0–100；total 未知（0）与超量收尾都落在边界', () => {
      expect(percentOf(0, 1_000)).toBe(0)
      expect(percentOf(381, 1_000)).toBe(38)
      expect(percentOf(999, 1_000)).toBe(99)
      expect(percentOf(1_000, 1_000)).toBe(100)
      expect(percentOf(1_200, 1_000)).toBe(100)
      expect(percentOf(0, 0)).toBe(0)
    })
  })

  describe('etaPresentation（剩余时间档位）', () => {
    it('速度为 0（停滞 / 连接中）：隐藏剩余时间', () => {
      expect(etaPresentation(381, 1_000, 0)).toEqual({ kind: 'hidden' })
      expect(etaPresentation(381, 1_000, -1)).toEqual({ kind: 'hidden' })
      expect(etaPresentation(0, 0, 100)).toEqual({ kind: 'hidden' })
    })

    it('已收齐（received >= total）：隐藏', () => {
      expect(etaPresentation(1_000, 1_000, 500)).toEqual({ kind: 'hidden' })
    })

    it('剩余不足 2 秒：「即将完成」档', () => {
      expect(etaPresentation(996, 1_000, 10)).toEqual({ kind: 'soon' })
    })

    it('剩余 2–60 秒：秒档向上取整', () => {
      // (1000-380)/10 = 62s？——62 >= 60 走分钟；此处取 61 秒内样本
      expect(etaPresentation(500, 1_000, 10)).toEqual({ kind: 'seconds', seconds: 50 })
      // 20.4s → 21s（向上取整）
      expect(etaPresentation(796, 1_000, 10)).toEqual({ kind: 'seconds', seconds: 21 })
    })

    it('剩余超过 1 分钟：分钟档向上取整', () => {
      // (1000-380)/10 = 62s → 2 分钟（向上取整）
      expect(etaPresentation(380, 1_000, 10)).toEqual({ kind: 'minutes', minutes: 2 })
    })
  })
})
