import { describe, expect, it } from 'vitest'

import { computeTabDropPlan } from '../layout/tab-drop-index'

/** 五标签口径 [A, B, C, D, E] 的落点断言辅助 */
function plan(sourceIndex: number, targetIndex: number, ratio: number, length = 5) {
  return computeTabDropPlan(sourceIndex, targetIndex, ratio, length)
}

describe('标签栏拖拽落点纯函数', () => {
  it('拖到首位（从右往左）：虚影在首位之前，reorder 目标序号 0', () => {
    expect(plan(2, 0, 0.1)).toEqual({ placeholderIndex: 0, toIndex: 0 })
    // 目标首位右半＝插到首位之后
    expect(plan(2, 0, 0.9)).toEqual({ placeholderIndex: 1, toIndex: 1 })
  })

  it('拖到末位（从左往右）：虚影在末位之后，reorder 目标序号为移除后末尾', () => {
    // 目标末位（index 4）右半：虚影占位序号 5（末尾之后），移除源 0 后插入序号 4
    expect(plan(0, 4, 0.9)).toEqual({ placeholderIndex: 5, toIndex: 4 })
    // 目标末位左半：插到末位之前（占位序号 4），移除源 0 后插入序号 3
    expect(plan(0, 4, 0.1)).toEqual({ placeholderIndex: 4, toIndex: 3 })
  })

  it('原位落点返回 null：拖自身、紧贴自身左右缘的落点均不移动', () => {
    // 拖自身（任意半区都是原位）
    expect(plan(1, 1, 0.1)).toBeNull()
    expect(plan(1, 1, 0.9)).toBeNull()
    // 左邻右半＝插到左邻之后即自身原位
    expect(plan(1, 0, 0.9)).toBeNull()
    // 右邻左半＝插到右邻之前即自身原位
    expect(plan(1, 2, 0.1)).toBeNull()
  })

  it('越界与无效输入返回 null', () => {
    // 空列表
    expect(plan(0, 0, 0.5, 0)).toBeNull()
    // 源索引越界（拖拽源已不在列表：拖拽途中被关闭）
    expect(plan(5, 1, 0.1)).toBeNull()
    expect(plan(-1, 1, 0.1)).toBeNull()
    // 目标索引越界
    expect(plan(1, 5, 0.1)).toBeNull()
    expect(plan(1, -1, 0.9)).toBeNull()
  })

  it('从右往左跨位移动：落点在目标之前，序号不受源右侧偏移影响', () => {
    // 源 4 → 目标 1 左半：插到 B 之前
    expect(plan(4, 1, 0.1)).toEqual({ placeholderIndex: 1, toIndex: 1 })
    // 源 3 → 目标 1 右半：插到 B 之后 C 之前（占位序号 2，目标在源左侧不减）
    expect(plan(3, 1, 0.9)).toEqual({ placeholderIndex: 2, toIndex: 2 })
  })

  it('从左往右跨位移动：源右侧的目标位换算后左移一位', () => {
    // 源 1 → 目标 3 右半：虚影在 D 之后（占位序号 4），移除源后插入序号 3
    expect(plan(1, 3, 0.6)).toEqual({ placeholderIndex: 4, toIndex: 3 })
    // 源 0 → 目标 2 左半：虚影在 C 之前（占位序号 2），移除源后插入序号 1
    expect(plan(0, 2, 0.4)).toEqual({ placeholderIndex: 2, toIndex: 1 })
  })

  it('半分边界：ratio 恰为 0.5 归后半（插到目标之后）', () => {
    expect(plan(3, 1, 0.5)).toEqual({ placeholderIndex: 2, toIndex: 2 })
  })
})
