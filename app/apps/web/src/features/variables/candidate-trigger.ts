import { cn } from 'cn'

/** 候选触发钮基础样式：悬浮 / 键盘聚焦 / 展开时显形（消费方须提供
 *  `relative` ＋ `group/field` 的包装——触发钮绝对定位于包装内缘，
 *  左右缘由消费方选挂下面的定位变体） */
const CANDIDATE_TRIGGER_BASE =
  'absolute top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-muted-foreground opacity-0 transition-[opacity,background-color] duration-150 outline-none group-hover/field:opacity-100 hover:bg-muted focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:opacity-100 [&_svg]:pointer-events-none [&_svg]:size-3.5'

/** 右缘触发钮（BaseUrl 候选两消费面；输入框为触发钮让出 pr-8） */
export const CANDIDATE_TRIGGER_CLASS = cn('right-1', CANDIDATE_TRIGGER_BASE)

/** 左缘常驻触发钮（批量导入的入口页候选；输入框为触发钮让出 pl-8）——
 *  不同于悬浮显形的右缘形态，左缘钮恒亮以提示候选清单的存在 */
export const CANDIDATE_TRIGGER_LEFT_CLASS = cn('left-1', CANDIDATE_TRIGGER_BASE, 'opacity-100')
