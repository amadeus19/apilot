import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryWrapper } from '@/test/render-providers'
import { useUpdatePromptStore } from '@/stores/update-prompt.store'

import { useUpdateFlow } from '../use-update-flow'
import { UpdateReadyDialog } from '../update-ready-dialog'

// 就绪弹窗纯视图测试：应用版本查询与事件订阅走 IPC 替身，弹窗请求与流程
// 状态经 store 直接驱动（store 模块级单例是唯一事实源，视图只做分派渲染）
const invokeMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))

const listenMock = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/event', () => ({ listen: listenMock }))

beforeEach(() => {
  vi.clearAllMocks()
  invokeMock.mockResolvedValue('0.9.3')
  listenMock.mockResolvedValue(vi.fn())
  useUpdateFlow.getState().reset()
  useUpdatePromptStore.getState().clear()
})

/** 请求就绪弹窗（模拟下载完成 / boot 扫场 / 等待重启横幅重开的 show 通道） */
function showReadyDialog(version: string): void {
  useUpdatePromptStore.getState().show({ version })
}

describe('更新就绪弹窗·文案按方向切换', () => {
  it('更新方向（默认）：标题「更新已就绪」、描述含版本插值、主按钮「立即安装」，附「稍后」', () => {
    useUpdateFlow.setState({ phase: 'ready', stagedVersion: '0.1.6' })
    showReadyDialog('0.1.6')
    render(<UpdateReadyDialog />, { wrapper: createQueryWrapper() })

    expect(screen.getByText('更新已就绪')).toBeInTheDocument()
    expect(
      screen.getByText(
        'v0.1.6 已下载并通过校验。要立即重启并安装吗？应用将关闭，安装完成后请重新打开。',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '立即安装' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '稍后' })).toBeInTheDocument()
  })

  it('回滚方向：标题「回滚已就绪」、描述含「回滚包」与「回滚到该版本」、主按钮「立即回滚」，附「稍后」', () => {
    useUpdateFlow.setState({
      phase: 'ready',
      stagedVersion: '0.0.9',
      availableVersion: '0.0.9',
      availableIsDowngrade: true,
    })
    showReadyDialog('0.0.9')
    render(<UpdateReadyDialog />, { wrapper: createQueryWrapper() })

    expect(screen.getByText('回滚已就绪')).toBeInTheDocument()
    expect(screen.getByText(/回滚包/)).toBeInTheDocument()
    expect(screen.getByText(/回滚到该版本/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '立即回滚' })).toBeInTheDocument()
    // 「稍后」不分方向：保留就绪包落等待重启横幅
    expect(screen.getByRole('button', { name: '稍后' })).toBeInTheDocument()
  })

  it('安装进行中：描述统一为安装中文案（不分方向），两按钮锁定', () => {
    // 回滚方向下进入安装推进：安装中文案不随方向出现变体
    useUpdateFlow.setState({
      phase: 'installing_exit',
      stagedVersion: '0.0.9',
      availableVersion: '0.0.9',
      availableIsDowngrade: true,
    })
    showReadyDialog('0.0.9')
    render(<UpdateReadyDialog />, { wrapper: createQueryWrapper() })

    expect(screen.getByText('正在启动安装，应用即将关闭…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '立即回滚' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '稍后' })).toBeDisabled()
  })
})
