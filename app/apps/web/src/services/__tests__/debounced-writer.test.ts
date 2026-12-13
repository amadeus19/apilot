import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DebouncedWriter } from '../debounced-writer'

/**
 * 防抖写核心：窗口合并、立即 flush、在途排队、卸载与失败语义。
 * 定时器用 fake timers 控制；write 以受控 promise 模拟在途写。
 */

interface Payload {
  value: string
}

function makeWriter(overrides?: {
  write?: (payload: Payload) => Promise<void>
  onError?: (error: unknown) => void
  debounceMs?: number
}) {
  const writes: Payload[] = []
  const write =
    overrides?.write ??
    ((payload: Payload) => {
      writes.push(payload)
      return Promise.resolve()
    })
  const onError = overrides?.onError ?? vi.fn()
  const writer = new DebouncedWriter<Payload>({
    write,
    onError,
    debounceMs: overrides?.debounceMs,
  })
  return { writer, writes, onError }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('防抖窗口合并', () => {
  it('窗口内多次编辑合并为一次落库，落库值为最后一次编辑', () => {
    const { writer, writes } = makeWriter()
    writer.schedule({ value: 'a' })
    writer.schedule({ value: 'b' })
    writer.schedule({ value: 'c' })
    vi.advanceTimersByTime(500)
    expect(writes).toEqual([{ value: 'c' }])
  })

  it('编辑重置窗口：临近到期再次编辑后需等满新窗口', () => {
    const { writer, writes } = makeWriter()
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(400)
    writer.schedule({ value: 'b' })
    vi.advanceTimersByTime(400)
    expect(writes).toEqual([])
    vi.advanceTimersByTime(100)
    expect(writes).toEqual([{ value: 'b' }])
  })
})

describe('立即落库', () => {
  it('无未写值时 flushNow 立即兑现且不写', async () => {
    const { writer, writes } = makeWriter()
    await writer.flushNow()
    expect(writes).toEqual([])
  })

  it('flushNow 绕过窗口立即写出并清除定时器', async () => {
    const { writer, writes } = makeWriter()
    writer.schedule({ value: 'a' })
    const flushed = writer.flushNow()
    expect(writes).toEqual([{ value: 'a' }])
    await flushed
    vi.advanceTimersByTime(1000)
    expect(writes).toEqual([{ value: 'a' }])
  })

  it('在途写未完成时 flushNow 排队补写，返回全部完成信号', async () => {
    let release: (() => void) | null = null
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const { writer, writes } = makeWriter({
      write: (payload) => {
        writes.push(payload)
        return gate
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    expect(writes).toEqual([{ value: 'a' }])
    writer.schedule({ value: 'b' })
    const flushed = writer.flushNow()
    expect(writes).toEqual([{ value: 'a' }])
    release!()
    await flushed
    expect(writes).toEqual([{ value: 'a' }, { value: 'b' }])
  })
})

describe('卸载收尾', () => {
  it('dispose 立即写出剩余值并使后续编辑失效', () => {
    const { writer, writes } = makeWriter()
    writer.schedule({ value: 'a' })
    writer.dispose()
    expect(writes).toEqual([{ value: 'a' }])
    writer.schedule({ value: 'b' })
    vi.advanceTimersByTime(1000)
    expect(writes).toEqual([{ value: 'a' }])
  })

  it('dispose 清除挂起定时器：窗口到期不再触发写', () => {
    const { writer, writes } = makeWriter()
    writer.schedule({ value: 'a' })
    // 先 flush 清空剩余值，再挂新编辑后 dispose：定时器被清、无剩余值
    writer.flushNow()
    writer.schedule({ value: 'b' })
    writer.dispose()
    vi.advanceTimersByTime(1000)
    expect(writes).toEqual([{ value: 'a' }])
  })

  it('在途写期间 dispose：在途完成后补写剩余值', async () => {
    let release: (() => void) | null = null
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const { writer, writes } = makeWriter({
      write: (payload) => {
        writes.push(payload)
        return gate
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    writer.schedule({ value: 'b' })
    writer.dispose()
    expect(writes).toEqual([{ value: 'a' }])
    release!()
    await vi.waitFor(() => {
      expect(writes).toEqual([{ value: 'a' }, { value: 'b' }])
    })
  })
})

describe('失败语义', () => {
  it('单次写失败经 onError 上报且不阻断后续编辑', async () => {
    let calls = 0
    const { writer, writes, onError } = makeWriter({
      write: () => {
        calls += 1
        if (calls === 1) return Promise.reject(new Error('boom'))
        writes.push({ value: 'ok' })
        return Promise.resolve()
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1)
    })
    writer.schedule({ value: 'b' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(writes).toEqual([{ value: 'ok' }])
    })
  })

  it('flushNow 对失败的写同样只上报并兑现', async () => {
    const { writer, onError } = makeWriter({
      write: () => Promise.reject(new Error('boom')),
    })
    writer.schedule({ value: 'a' })
    await writer.flushNow()
    expect(onError).toHaveBeenCalledTimes(1)
  })
})

describe('严格落盘（同步应用前置通道）', () => {
  it('整包写失败后 flushStrictly 重试仍失败：带原始错误 reject', async () => {
    const cause = new Error('payload too large')
    const { writer } = makeWriter({ write: () => Promise.reject(cause) })
    writer.schedule({ value: 'a' })
    await expect(writer.flushStrictly()).rejects.toBe(cause)
  })

  it('失败的整包在严格落盘时以同载荷重写一次，成功则兑现', async () => {
    let calls = 0
    const { writer, onError } = makeWriter({
      write: () => {
        calls += 1
        // 首写失败（瞬态，如 DB_BUSY），重试成功
        if (calls === 1) return Promise.reject(new Error('db busy'))
        return Promise.resolve()
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(calls).toBe(1)
    })
    await expect(writer.flushStrictly()).resolves.toBeUndefined()
    // 失败包被原样重写一次（payload 值不丢），不上报第二次
    expect(calls).toBe(2)
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('在途写失败被严格落盘等到后以失败载荷重写，成功则兑现', async () => {
    let calls = 0
    let release: (() => void) | null = null
    const gate = new Promise<void>((_, reject) => {
      release = () => reject(new Error('in-flight failed'))
    })
    const { writer } = makeWriter({
      write: () => {
        calls += 1
        // 首写挂起后被外部落定为失败；严格入口的等待随后发起的重试直接成功
        if (calls === 1) return gate
        return Promise.resolve()
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    const strictly = writer.flushStrictly()
    release!()
    await expect(strictly).resolves.toBeUndefined()
    expect(calls).toBe(2)
  })

  it('重写仍失败：带原始错误 reject 且 onError 不因严格入口被再次调用', async () => {
    const cause = new Error('still busy')
    let calls = 0
    const { writer, onError } = makeWriter({
      write: () => {
        calls += 1
        return Promise.reject(cause)
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(calls).toBe(1)
    })
    await expect(writer.flushStrictly()).rejects.toBe(cause)
    // 原始失败 + 严格入口重试各写一次；上报只有用户编辑时那一次
    expect(calls).toBe(2)
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('重写成功后失败载荷清空：后续严格落盘不再重写旧包', async () => {
    let calls = 0
    const { writer } = makeWriter({
      write: () => {
        calls += 1
        if (calls === 1) return Promise.reject(new Error('db busy'))
        return Promise.resolve()
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(calls).toBe(1)
    })
    await expect(writer.flushStrictly()).resolves.toBeUndefined()
    // 严格落盘再次进入：无粘性失败、无失败载荷，不再发起第三次写
    await expect(writer.flushStrictly()).resolves.toBeUndefined()
    expect(calls).toBe(2)
  })

  it('失败后下一次整包写成功则严格落盘兑现（成功包覆盖失败包，不再重试）', async () => {
    let calls = 0
    const { writer } = makeWriter({
      write: () => {
        calls += 1
        if (calls === 1) return Promise.reject(new Error('boom'))
        return Promise.resolve()
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(calls).toBe(1)
    })
    // 新编辑的整包写成功＝失败包被最新值覆盖
    writer.schedule({ value: 'b' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(calls).toBe(2)
    })
    await expect(writer.flushStrictly()).resolves.toBeUndefined()
    expect(calls).toBe(2)
  })

  it('无待写值且重写仍失败：严格落盘仍感知粘性失败并带原始错误 reject', async () => {
    const cause = new Error('boom')
    let calls = 0
    const { writer } = makeWriter({
      write: () => {
        calls += 1
        return Promise.reject(cause)
      },
    })
    writer.schedule({ value: 'a' })
    await writer.flushNow()
    // 此后无新编辑（无待写值）：严格落盘以失败载荷重写，仍失败即 reject
    await expect(writer.flushStrictly()).rejects.toBe(cause)
    expect(calls).toBe(2)
  })

  it('flushNow 对失败包不做自动重试（容错路径不变）', async () => {
    let calls = 0
    const { writer, onError } = makeWriter({
      write: () => {
        calls += 1
        if (calls === 1) return Promise.reject(new Error('boom'))
        return Promise.resolve()
      },
    })
    writer.schedule({ value: 'a' })
    vi.advanceTimersByTime(500)
    await vi.waitFor(() => {
      expect(calls).toBe(1)
    })
    // 容错版只兑现不重写：重试出路只存在于严格入口
    await expect(writer.flushNow()).resolves.toBeUndefined()
    expect(calls).toBe(1)
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('严格落盘不二次上报：onError 只在写路径调用一次', async () => {
    const { writer, onError } = makeWriter({ write: () => Promise.reject(new Error('boom')) })
    writer.schedule({ value: 'a' })
    await expect(writer.flushStrictly()).rejects.toThrow('boom')
    expect(onError).toHaveBeenCalledTimes(1)
  })
})
