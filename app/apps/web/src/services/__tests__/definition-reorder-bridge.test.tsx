import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// —— 事件订阅替换：捕获回刷完成事件的处理器，unlisten 走桩 ——
const bridge = vi.hoisted(() => ({
  unlisten: vi.fn(),
  handler: null as (() => void) | null,
}))
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async (_name: string, handler: () => void) => {
    bridge.handler = handler
    return bridge.unlisten
  }),
}))

import { queryClient } from '@/app/query-client'

import { useDefinitionReorderBridge } from '../definition-reorder-bridge'

beforeEach(() => {
  bridge.unlisten.mockClear()
  bridge.handler = null
  vi.restoreAllMocks()
})

describe('回刷完成 → 文档查询失效桥接', () => {
  it('事件到达失效 endpoint-doc 前缀查询，不碰其他前缀', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue({} as never)
    const { unmount } = renderHook(() => useDefinitionReorderBridge())
    await waitFor(() => {
      expect(bridge.handler).not.toBeNull()
    })

    bridge.handler!()
    expect(invalidate).toHaveBeenCalledTimes(1)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['endpoint-doc'] })

    unmount()
    invalidate.mockRestore()
  })

  it('卸载注销订阅恰好一次（资源所有权四问）', async () => {
    const { unmount } = renderHook(() => useDefinitionReorderBridge())
    await waitFor(() => {
      expect(bridge.handler).not.toBeNull()
    })
    expect(bridge.unlisten).not.toHaveBeenCalled()
    unmount()
    expect(bridge.unlisten).toHaveBeenCalledTimes(1)
  })

  it('注册完成前卸载（竞速）：完成侧立即注销', async () => {
    const { unmount } = renderHook(() => useDefinitionReorderBridge())
    // 未等订阅 Promise 落定即卸载：disposed 标志使 then 分支直接注销
    unmount()
    await waitFor(() => {
      expect(bridge.unlisten).toHaveBeenCalledTimes(1)
    })
  })
})
