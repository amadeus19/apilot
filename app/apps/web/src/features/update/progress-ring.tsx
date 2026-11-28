import { LoaderCircleIcon } from 'lucide-react'
import { cn } from 'cn'

/**
 * 环形下载进度（下载段进度区的环）：百分比在环内，环色随回滚方向切换；
 * 无量化进度的阶段（连接中 / 校验与准备）busy 态在环内转圈。读屏语义经
 * role="progressbar" 的 aria 值域暴露，视觉百分比文本对读屏冗余。
 */
export function ProgressRing({
  value,
  warn = false,
  busy = false,
}: {
  /** 百分比 0–100 */
  value: number
  /** 回滚方向：环与转圈用警示色区分 */
  warn?: boolean
  /** 环内转圈（无量化进度阶段），百分比文本让位 */
  busy?: boolean
}) {
  const radius = 19
  const circumference = 2 * Math.PI * radius
  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="relative flex size-12 shrink-0 items-center justify-center"
    >
      <svg viewBox="0 0 44 44" className="absolute size-full -rotate-90">
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          strokeWidth="3"
          className="stroke-secondary"
        />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(100, Math.max(0, value)) / 100)}
          className={cn(
            'transition-[stroke-dashoffset] duration-150 ease-linear',
            warn ? 'stroke-warning' : 'stroke-primary',
          )}
        />
      </svg>
      {busy ? (
        <LoaderCircleIcon
          className={cn('size-3.5 shrink-0 animate-spin', warn ? 'text-warning' : 'text-primary')}
        />
      ) : (
        <span className="font-mono text-xs text-foreground tabular-nums">{value}%</span>
      )}
    </span>
  )
}
