import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ProgressRing } from '../progress-ring'

/**
 * 环形下载进度：读屏值域（progressbar aria）与百分比文本、busy 转圈态、
 * 回滚警示色档位。锁定语义契约，不锁 SVG 细节。
 */
describe('ProgressRing（环形下载进度）', () => {
  it('百分比在环内，progressbar aria 值随 value', () => {
    render(<ProgressRing value={38} />)
    const ring = screen.getByRole('progressbar')
    expect(ring).toHaveAttribute('aria-valuenow', '38')
    expect(ring).toHaveAttribute('aria-valuemin', '0')
    expect(ring).toHaveAttribute('aria-valuemax', '100')
    expect(screen.getByText('38%')).toBeInTheDocument()
  })

  it('busy 态环内转圈：百分比文本让位，aria 值域保留', () => {
    render(<ProgressRing value={100} busy />)
    const ring = screen.getByRole('progressbar')
    expect(ring).toHaveAttribute('aria-valuenow', '100')
    expect(screen.queryByText('100%')).not.toBeInTheDocument()
    // 转圈图标（animate-spin）
    expect(ring.querySelector('.animate-spin')).not.toBeNull()
  })

  it('回滚方向：环与转圈用警示色档（warn）', () => {
    const { unmount } = render(<ProgressRing value={38} busy warn />)
    expect(screen.getByRole('progressbar').querySelector('.text-warning')).not.toBeNull()
    unmount()
    render(<ProgressRing value={38} />)
    // 默认档用主色环
    expect(screen.getByRole('progressbar').querySelector('.stroke-primary')).not.toBeNull()
  })
})
