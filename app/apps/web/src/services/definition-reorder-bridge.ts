import * as React from 'react'

import { listen } from '@tauri-apps/api/event'

import { queryClient } from '@/app/query-client'
import { workbenchKeys } from '@/services/workbench-api'

/**
 * 存量定义一次性回刷的完成事件：Rust 侧启动后台任务整轮完成后发出
 * （载荷恒空对象；标记幂等——只在真正执行了回刷的那次启动发出）。
 */
export const DEFINITION_ORDER_BACKFILLED_EVENT = 'sync://definition-order-backfilled'

/**
 * 回刷完成 → 接口文档查询失效桥接（App 根挂载单点）：文档查询 staleTime
 * 为会话级，回刷重写落库定义后不失效会继续显示缓存旧值。回刷是全局
 * 一次性事件（跨全部服务），整根前缀失效而非逐服务。挂载点在 App 根
 * 层的原因：启动时会话恢复会重开上次的接口标签页并取文档，监听必须先于
 * 任何取文档的组件挂上，否则「取数早于回刷完成、监听晚于事件」会留下旧
 * 顺序。
 *
 * 资源所有权：effect 安装、卸载 unlisten；订阅 Promise 与卸载竞速时以
 * disposed 标志在完成侧立即注销。应用会话级订阅（桌面单进程，进程退出即
 * 释放）；IPC 通道不可用（测试环境）时静默跳过。
 */
export function useDefinitionReorderBridge(): void {
  React.useEffect(() => {
    let disposed = false
    let unlisten: (() => void) | null = null
    void listen(DEFINITION_ORDER_BACKFILLED_EVENT, () => {
      // 回刷只重写定义键序，仅失效文档查询（用户数据查询零触碰）
      void queryClient.invalidateQueries({ queryKey: workbenchKeys.endpointDocRoot() })
    })
      .then((fn) => {
        if (disposed) fn()
        else unlisten = fn
      })
      .catch(() => {
        // 环境无 IPC（测试）：跳过订阅
      })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])
}
