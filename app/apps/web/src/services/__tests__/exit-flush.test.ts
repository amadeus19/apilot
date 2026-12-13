import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DraftFlushAbortedError,
  ENDPOINT_DRAFT_FLUSHER_ID,
  flushAllForExit,
  flushEndpointDraftForApply,
  registerExitFlusher,
} from '../exit-flush'

describe('退出收尾注册表（资源四问闭环）', () => {
  it('注册 → flush 依次执行；注销后不再执行', async () => {
    const calls: string[] = []
    const unregisterA = registerExitFlusher('a', () => {
      calls.push('a')
    })
    const unregisterB = registerExitFlusher('b', () => {
      calls.push('b')
    })

    await flushAllForExit()
    expect(calls).toEqual(['a', 'b'])

    unregisterA()
    calls.length = 0
    await flushAllForExit()
    expect(calls).toEqual(['b'])

    unregisterB()
  })

  it('同 id 重复注册：幂等覆盖（不增长注册表）', async () => {
    const calls: string[] = []
    const unregisterFirst = registerExitFlusher('same', () => {
      calls.push('first')
    })
    registerExitFlusher('same', () => {
      calls.push('second')
    })
    unregisterFirst() // 旧项注销不误摘新项（幂等注销语义）
    await flushAllForExit()
    expect(calls).toEqual(['second'])
  })

  it('单项失败不阻断其余收尾（逐项容错）', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const calls: string[] = []
    registerExitFlusher('boom', () => {
      throw new Error('flush failed')
    })
    registerExitFlusher('after', () => {
      calls.push('after')
    })
    await flushAllForExit()
    expect(calls).toEqual(['after'])
    expect(errSpy).toHaveBeenCalledOnce()
    errSpy.mockRestore()
  })

  it('异步收尾按注册顺序 await（会话保存先于放行）', async () => {
    const order: string[] = []
    registerExitFlusher('slow', async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      order.push('slow-done')
    })
    registerExitFlusher('fast', () => {
      order.push('fast-started')
    })
    await flushAllForExit()
    expect(order).toEqual(['slow-done', 'fast-started'])
  })
})

describe('草稿写通道的严格 flush（同步应用前的落盘前置）', () => {
  const unregisters: Array<() => void> = []
  afterEach(() => {
    for (const unregister of unregisters.splice(0)) unregister()
  })

  it('有注册项时等待防抖写完成后兑现', async () => {
    const order: string[] = []
    unregisters.push(
      registerExitFlusher(ENDPOINT_DRAFT_FLUSHER_ID, async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
        order.push('draft-flushed')
      }),
    )
    order.push('flush-started')
    await flushEndpointDraftForApply()
    expect(order).toEqual(['flush-started', 'draft-flushed'])
  })

  it('无注册项时立即兑现（编辑器未挂载＝无未落盘草稿）', async () => {
    await expect(flushEndpointDraftForApply()).resolves.toBeUndefined()
  })

  it('失败向上抛为可辨识的中止错误；退出收尾的逐项容错行为不变', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cause = new Error('write rejected')
    unregisters.push(registerExitFlusher(ENDPOINT_DRAFT_FLUSHER_ID, () => Promise.reject(cause)))
    const aborted = await flushEndpointDraftForApply().then(
      () => null,
      (err: unknown) => err,
    )
    expect(aborted).toBeInstanceOf(DraftFlushAbortedError)
    expect((aborted as DraftFlushAbortedError).cause).toBe(cause)
    // 严格入口的失败不外溢到退出收尾：同一注册项在退出链路里照常容错
    await expect(flushAllForExit()).resolves.toBeUndefined()
    errSpy.mockRestore()
  })

  it('注册项 reject 时退出收尾照常执行后续注册项，严格入口上抛中止错误', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cause = new Error('write rejected')
    const order: string[] = []
    unregisters.push(registerExitFlusher(ENDPOINT_DRAFT_FLUSHER_ID, () => Promise.reject(cause)))
    unregisters.push(
      registerExitFlusher('after-draft', () => {
        order.push('after-executed')
      }),
    )
    // 严格落盘入口感知失败并上抛可辨识的中止错误（原始错误挂 cause）
    await expect(flushEndpointDraftForApply()).rejects.toMatchObject({
      name: 'DraftFlushAbortedError',
      cause,
    })
    // 退出收尾不因同一失败阻断：后续注册项照常执行
    await flushAllForExit()
    expect(order).toEqual(['after-executed'])
    errSpy.mockRestore()
  })
})
