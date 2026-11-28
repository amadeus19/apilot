import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryWrapper } from '@/test/render-providers'
import { useSettingsStore } from '@/stores/settings.store'
import { useUpdatePromptStore } from '@/stores/update-prompt.store'

import { useUpdateFlow } from '../use-update-flow'
import { UpdateSection } from '../update-section'

// 更新段纯视图测试：应用版本查询与事件订阅走 IPC 替身，流程状态经 store
// setState 直接驱动（store 模块级单例是唯一事实源，视图只做分派渲染）
const invokeMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))

const listenMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/event', () => ({ listen: listenMock }))

beforeEach(() => {
  vi.clearAllMocks()
  invokeMock.mockResolvedValue('0.9.3')
  listenMock.mockResolvedValue(vi.fn())
  useSettingsStore.getState().hydrateFromBoot(null, null)
  useUpdateFlow.getState().reset()
  useUpdatePromptStore.getState().clear()
})

describe('更新段·等待重启横幅（按方向切换）', () => {
  it('前向方向：success 横幅提示重启后完成安装，动作「立即安装」重开就绪弹窗', async () => {
    const user = userEvent.setup()
    useUpdateFlow.setState({ phase: 'ready_waiting', stagedVersion: '0.1.6' })
    render(<UpdateSection />, { wrapper: createQueryWrapper() })

    const text = 'v0.1.6 已下载并通过校验，重启后完成安装'
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByText(text).parentElement?.className).toContain('border-success/40')
    expect(screen.getByText(text).parentElement?.className).not.toContain('border-warning/40')

    await user.click(screen.getByRole('button', { name: '立即安装' }))
    expect(useUpdateFlow.getState().phase).toBe('ready')
    expect(useUpdatePromptStore.getState().pending).toMatchObject({ version: '0.1.6' })
  })

  it('回滚方向：warning 横幅声明本次会话内安装、重启后需重新下载（暂存包不跨启动保留）', () => {
    useUpdateFlow.setState({
      phase: 'ready_waiting',
      stagedVersion: '0.0.9',
      availableVersion: '0.0.9',
      availableIsDowngrade: true,
    })
    render(<UpdateSection />, { wrapper: createQueryWrapper() })

    const text = '回滚包 v0.0.9 已就绪：本次会话内可随时安装，重启后需重新下载'
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByText(text).parentElement?.className).toContain('border-warning/40')
    expect(screen.getByText(text).parentElement?.className).not.toContain('border-success/40')
    // 动作不变：立即安装重开就绪弹窗
    expect(screen.getByRole('button', { name: '立即安装' })).toBeInTheDocument()
  })
})

describe('更新段·检查更新按钮门控', () => {
  it('安装退出锁定与就绪弹窗在场时置灰；闲置与等待重启态可点', () => {
    const view = render(<UpdateSection />, { wrapper: createQueryWrapper() })

    // 闲置：可点
    expect(screen.getByRole('button', { name: '检查更新' })).toBeEnabled()

    act(() => {
      useUpdateFlow.setState({ phase: 'installing_exit' })
    })
    expect(screen.getByRole('button', { name: '检查更新' })).toBeDisabled()

    act(() => {
      useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    })
    expect(screen.getByRole('button', { name: '检查更新' })).toBeDisabled()

    act(() => {
      useUpdateFlow.setState({ phase: 'ready_waiting' })
    })
    expect(screen.getByRole('button', { name: '检查更新' })).toBeEnabled()
    view.unmount()
  })
})
