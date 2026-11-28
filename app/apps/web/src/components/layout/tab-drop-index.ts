/**
 * 标签栏拖拽落点计算（纯函数层）：dragOver / drop 共用同一口径换算落点，
 * drop 不依赖 dragOver 留下的中间态（两事件目标错位时以 drop 自身判定为准，
 * 陈旧虚影不误导落点）。
 *
 * 口径：
 * - 悬停点在目标标签内左半（ratio < 0.5）＝插到目标之前，右半＝插到目标
 *   之后（与导航行上下半分同口径）；
 * - 虚影占位序号＝含源标签在内的原数组坐标（第 index 个标签之前，length＝
 *   末尾之后）；
 * - toIndex＝移除源标签后的插入序号（tabs store reorder 的契约：源右侧的
 *   插入位整体左移一位）；
 * - 原位（换算后 toIndex 等于源索引：源自身、或紧贴源左右缘的落点）＝无需
 *   移动，返回 null（虚影不显示、松手不下发）。
 */

/** 拖拽落点：虚影占位序号与 reorder 目标序号 */
export interface TabDropPlan {
  /** 虚影占位序号（含源在内的原数组坐标：插在第 index 个标签之前） */
  placeholderIndex: number
  /** store reorder 的目标序号（移除源标签后的插入序号） */
  toIndex: number
}

/**
 * 计算拖拽落点：sourceIndex / targetIndex 越界或 length 非正（无效事件链）
 * 与原位落点均返回 null；有效且非原位时返回虚影占位序号与 reorder 目标序号。
 */
export function computeTabDropPlan(
  sourceIndex: number,
  targetIndex: number,
  ratio: number,
  length: number,
): TabDropPlan | null {
  if (length <= 0) return null
  if (sourceIndex < 0 || sourceIndex >= length) return null
  if (targetIndex < 0 || targetIndex >= length) return null
  const placeholderIndex = ratio < 0.5 ? targetIndex : targetIndex + 1
  // 移除源标签后，其右侧的插入位整体左移一位
  const toIndex = placeholderIndex > sourceIndex ? placeholderIndex - 1 : placeholderIndex
  if (toIndex === sourceIndex) return null
  return { placeholderIndex, toIndex }
}
