import * as React from 'react'

import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  ScrollArea,
} from '@workspace/ui/components'

import { SEMANTIC_ICONS } from '@/features/icons/semantic-icons'
import { AddCandidateRow, CandidateRows } from '@/features/variables/base-url-picker'
import { CANDIDATE_TRIGGER_LEFT_CLASS } from '@/features/variables/candidate-trigger'
import { useI18n } from '@/i18n'
import {
  IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT,
  IMPORT_ENTRY_URL_CANDIDATES_MAX_LENGTH,
  SETTING_VALUE_MAX_BYTES,
  importEntryUrlCandidatesByteSize,
} from '@/lib/settings-schema'
import { reportError } from '@/services/error-center'
import { useSettingsStore } from '@/stores/settings.store'
import { WORKSPACE_SETTINGS_TAB_ID, useTabsStore } from '@/stores/tabs.store'
import { useWorkspacesStore, type WorkspacesDialog } from './workspaces.store'
import {
  defaultCheckedIndexes,
  importSelectAllState,
  annotateImportGroups,
  type ImportGroupCheck,
} from './import-groups'
import {
  useServiceImportMutations,
  useWorkspaceMutations,
  useWorkspaceServiceMutations,
  useWorkspaceServicesQuery,
  useWorkspacesQuery,
} from './api'

/**
 * 工作空间域对话框宿主（全局唯一挂载）：工作空间（新建 / 重命名 / 删除
 * 确认）、服务（新建 / 编辑，名称 + 可选文档地址同构接口树表单、删除确认）
 * 与批量导入向导（入口页地址 → 分组勾选两步）。开合与向导态由
 * workspaces.store 持有；消费方（左栏树视图、工作空间详情页）只发 store
 * 信号，IPC 提交与错误呈现（reportError）自持在本组件——宿主全局在场，
 * 对话框不随左栏视图切换丢失宿主。
 */

/** 表单骨架：受控开合 + 提交行（取消 / 保存，提交 pending 防重复） */
function FormShell({
  title,
  onClose,
  onSubmit,
  submitLabel,
  submitDisabled,
  submitPending,
  children,
}: {
  title: string
  onClose: () => void
  onSubmit: (event: React.FormEvent) => void
  submitLabel: string
  submitDisabled?: boolean
  submitPending?: boolean
  children: React.ReactNode
}) {
  const { t } = useI18n()
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit(event)
          }}
          className="grid gap-4"
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('workspace.cancel')}
            </Button>
            <Button type="submit" disabled={submitDisabled || submitPending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** 工作空间表单：新建 / 重命名（重命名只动名称；BaseUrl 编辑归设置页） */
function WorkspaceFormDialog({
  state,
  onClose,
  onSubmit,
  submitPending,
}: {
  state: Extract<WorkspacesDialog, { type: 'ws-new' | 'ws-rename' }>
  onClose: () => void
  onSubmit: (name: string) => void
  submitPending: boolean
}) {
  const { t } = useI18n()
  const isNew = state.type === 'ws-new'
  const [name, setName] = React.useState(isNew ? '' : state.name)
  return (
    <FormShell
      title={isNew ? t('workspace.wsNewTitle') : t('workspace.wsRenameTitle')}
      onClose={onClose}
      submitLabel={t('workspace.save')}
      submitDisabled={name.trim() === ''}
      submitPending={submitPending}
      onSubmit={() => onSubmit(name.trim())}
    >
      <Field label={t('workspace.wsNameLabel')}>
        <Input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
      </Field>
    </FormShell>
  )
}

/** 服务表单：新建 / 编辑同构（名称 + 可选文档地址；空地址＝纯手工容器） */
function ServiceFormDialog({
  state,
  onClose,
  onSubmit,
  submitPending,
}: {
  state: Extract<WorkspacesDialog, { type: 'service-new' | 'service-edit' }>
  onClose: () => void
  onSubmit: (name: string, docUrl: string | null) => void
  submitPending: boolean
}) {
  const { t } = useI18n()
  const isNew = state.type === 'service-new'
  const [name, setName] = React.useState(isNew ? '' : state.name)
  const [docUrl, setDocUrl] = React.useState(isNew ? '' : (state.docUrl ?? ''))
  return (
    <FormShell
      title={isNew ? t('workspace.serviceNewTitle') : t('workspace.serviceEditTitle')}
      onClose={onClose}
      submitLabel={t('workspace.save')}
      submitDisabled={name.trim() === ''}
      submitPending={submitPending}
      onSubmit={() => {
        const url = docUrl.trim() === '' ? null : docUrl.trim()
        onSubmit(name.trim(), url)
      }}
    >
      <Field label={t('workspace.serviceNameLabel')}>
        <Input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
      </Field>
      <Field label={t('workspace.serviceDocUrlLabel')}>
        <Input
          value={docUrl}
          onChange={(event) => setDocUrl(event.target.value)}
          placeholder={t('workspace.serviceDocUrlPlaceholder')}
        />
      </Field>
    </FormShell>
  )
}

/** 删除确认（级联范围在描述文案明示，确认钮 destructive） */
function DeleteConfirmDialog({
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
  confirmPending,
}: {
  title: string
  description: string
  confirmLabel: string
  onClose: () => void
  onConfirm: () => void
  confirmPending: boolean
}) {
  const { t } = useI18n()
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('workspace.cancel')}
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={confirmPending}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * 入口页地址候选浮层（absolute 内联，贴宿主输入框下缘——不用 portal：
 * modal Dialog 会把 body 下的游离内容从可达性树隐藏，浮层留在 Dialog
 * DOM 内读屏才可达，Tab 焦点圈定也覆盖浮层内的新增行）。行呈现与新增行
 * 复用变量域候选原语（CandidateRows / AddCandidateRow）；候选存全局
 * settings 键 `importEntryUrlCandidates`（不随工作空间，重启保持），写穿
 * 经 settings store（满额 / 空串 / 重复在 store 侧写前拦截）。Esc 在浮层
 * 根节点就地关层并截断冒泡（覆盖候选行 / 行内删除钮等无专属处理的元素），
 * 防 Dialog 连坐关闭。
 */
function EntryUrlCandidatesOverlay({
  items,
  entryUrl,
  onPick,
  onRemove,
  draft,
  onDraftChange,
  onSubmitDraft,
  onClose,
}: {
  items: readonly string[]
  /** 输入框当前值（等值候选行打勾标识） */
  entryUrl: string
  onPick: (url: string) => void
  onRemove: (url: string) => void
  draft: string
  onDraftChange: (value: string) => void
  onSubmitDraft: () => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const full = items.length >= IMPORT_ENTRY_URL_CANDIDATES_MAX_COUNT
  // 草稿加入后整键超字节上限（settings 落库单键 4096 字节，store 闸门同界线）：
  // 新增按钮禁用、草稿保留供删减；字节数与 store 写前拦截共用同一纯函数
  const trimmedDraft = draft.trim()
  const storageFull =
    trimmedDraft !== '' &&
    importEntryUrlCandidatesByteSize([...items, trimmedDraft]) > SETTING_VALUE_MAX_BYTES
  return (
    <div
      data-entry-url-overlay=""
      data-testid="entry-url-candidates"
      onKeyDown={(event) => {
        // 浮层内任意元素（候选行 / 行内删除钮 / 新增行）的 Esc 就地关层并
        // 截断冒泡：Dialog 在 document 层的 Escape 监听会连坐关容器；合成
        // 输入期间不处理（与主输入框同口径）
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
      }}
      className="absolute top-full left-0 z-50 mt-1 flex w-2/3 min-w-60 origin-top-left animate-in flex-col rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 fade-in-0 zoom-in-95 slide-in-from-top-2"
    >
      <CandidateRows
        items={items.map((url) => ({ id: url, url }))}
        currentUrl={entryUrl}
        onPick={onPick}
        onDelete={(id) => onRemove(id)}
        testIdPrefix="entry-url-candidates"
        emptyText={t('workspace.importEntryCandidatesEmpty')}
        removeLabel={(url) => t('workspace.importEntryCandidatesRemove', { url })}
      />
      <AddCandidateRow
        value={draft}
        onValueChange={onDraftChange}
        onSubmit={onSubmitDraft}
        pending={false}
        disabled={full || storageFull}
        maxLength={IMPORT_ENTRY_URL_CANDIDATES_MAX_LENGTH}
        placeholder={t('workspace.importEntryCandidatesAddPlaceholder')}
        buttonLabel={t('workspace.importEntryCandidatesAdd')}
        testIdPrefix="entry-url-candidates"
      />
      {/* 满额与整键字节超限的点名提示：写前拦截的界面面（store 侧闸门同口径
          兜底）；满额时新增行已禁用草稿不再变化，两态并存按满额呈现 */}
      {(full || storageFull) && (
        <p className="px-2 pt-1.5 text-xs text-muted-foreground">
          {full
            ? t('workspace.importEntryCandidatesLimit')
            : t('workspace.importEntryCandidatesStorageFull')}
        </p>
      )}
    </div>
  )
}

/**
 * 入口页地址字段（候选下拉宿主）：输入值仍在 workspaces.store 的
 * importEntryUrl（初值空、占位文案不变）；候选下拉由输入框左缘的图标
 * 触发钮开合（与 BaseUrl 候选下拉同款触发形态——聚焦不再自动弹出），
 * 点选回填、行尾逐条删除、浮层内新增写穿。浮层开着时主输入框的 Enter
 * 被拦截（宿主是表单，穿透即误提交「发现服务」）；Esc 或点击浮层 /
 * 触发钮 / 输入框之外关闭。
 */
function EntryUrlCandidatesField() {
  const { t } = useI18n()
  const entryUrl = useWorkspacesStore((s) => s.importEntryUrl)
  const setEntryUrl = useWorkspacesStore((s) => s.setImportEntryUrl)
  const items = useSettingsStore((s) => s.importEntryUrlCandidates.items)
  const addCandidate = useSettingsStore((s) => s.addImportEntryUrlCandidate)
  const removeCandidate = useSettingsStore((s) => s.removeImportEntryUrlCandidate)

  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState('')

  // 点击外部关闭：浮层 / 触发钮 / 主输入框之外的按下即收（capture 阶段先于
  // 目标元素的 click 处理——先收下拉再让点击落到其目标上；触发钮在排除集内
  // 才能让 click 的开合翻转生效，否则按下先收、点击又开，钮关不掉浮层）
  React.useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element) {
        if (target.closest('[data-entry-url-overlay], [data-entry-url-trigger]')) return
        if (inputRef.current?.contains(target)) return
      }
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  /** 点选候选：回填输入框并收浮层（焦点回输入框） */
  const pick = (url: string) => {
    setEntryUrl(url)
    setOpen(false)
    inputRef.current?.focus()
  }

  /** 删除候选：清单写回 settings */
  const remove = (url: string) => {
    removeCandidate(url)
  }

  /** 新增候选：store 写前拦截（成功才清空草稿，失败保留输入供修正） */
  const submitDraft = () => {
    if (addCandidate(draft)) setDraft('')
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (!open) return
    if (event.key === 'Enter') {
      // 浮层开着时 Enter 恒拦截（不穿透给表单——穿透即误提交「发现服务」）；
      // 浮层已关的 Enter 才是表单提交
      event.preventDefault()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      // 防御性截断冒泡：Dialog 在 document 层的 Escape 监听会连坐关容器——
      // 浮层已就地关闭，事件不再外泄
      event.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <Field label={t('workspace.importEntryLabel')}>
      {/* group/field + relative：锚定浮层（absolute 贴输入框下缘，宽 2/3——
          不占满整行，避免压住右对齐的底部按钮）与左缘常驻触发钮（恒亮，
          不做悬浮显形），随 Dialog DOM 内布局 */}
      <div className="group/field relative">
        <Input
          ref={inputRef}
          value={entryUrl}
          onChange={(event) => setEntryUrl(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('workspace.importEntryPlaceholder')}
          autoFocus
          className="pl-8"
        />
        {/* 候选触发钮：点击开合（与 BaseUrl 候选下拉同款触发形态）；
            开着时 Esc 先关层并截断冒泡，防 Dialog 连坐关闭 */}
        <button
          type="button"
          aria-label={t('workspace.importEntryCandidatesOpen')}
          title={t('workspace.importEntryCandidatesOpen')}
          aria-expanded={open || undefined}
          data-testid="entry-url-candidates-trigger"
          data-entry-url-trigger=""
          className={CANDIDATE_TRIGGER_LEFT_CLASS}
          onClick={() => setOpen((prev) => !prev)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && open) {
              event.preventDefault()
              event.stopPropagation()
              setOpen(false)
            }
          }}
        >
          <SEMANTIC_ICONS.baseUrlSwitch aria-hidden />
        </button>
        {open && (
          <EntryUrlCandidatesOverlay
            items={items}
            entryUrl={entryUrl}
            onPick={pick}
            onRemove={remove}
            draft={draft}
            onDraftChange={setDraft}
            onSubmitDraft={submitDraft}
            onClose={() => {
              setOpen(false)
              // 关层后焦点回主输入框：浮层卸载时焦点原本落在浮层内的行上，
              // 不回焦会掉到 body
              inputRef.current?.focus()
            }}
          />
        )}
      </div>
    </Field>
  )
}

/** 批量导入向导：entry（输入入口页地址）→ groups（勾选发现分组）两步；
 * 步骤与勾选态经 workspaces.store 持有，提交与错误呈现归视图层。 */
function ImportDialog({
  onClose,
  onDiscover,
  onImport,
  discoverPending,
  importPending,
}: {
  onClose: () => void
  onDiscover: (entryUrl: string) => void
  onImport: (groups: readonly ImportGroupCheck[]) => void
  discoverPending: boolean
  importPending: boolean
}) {
  const { t } = useI18n()
  const step = useWorkspacesStore((s) => s.importStep)
  const entryUrl = useWorkspacesStore((s) => s.importEntryUrl)
  const groups = useWorkspacesStore((s) => s.importGroups)
  const checked = useWorkspacesStore((s) => s.importChecked)
  const toggleChecked = useWorkspacesStore((s) => s.toggleImportChecked)
  const setChecked = useWorkspacesStore((s) => s.setImportChecked)
  const backToEntry = useWorkspacesStore((s) => s.backToImportEntry)
  // 表头全选三态：由可勾行全集推导（名称撞车行不在全集内）
  const selectAll = importSelectAllState(groups, checked)

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('workspace.importTitle')}</DialogTitle>
          {step === 'entry' && (
            <DialogDescription>{t('workspace.importEntryHint')}</DialogDescription>
          )}
        </DialogHeader>
        {step === 'entry' ? (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (entryUrl.trim() !== '' && !discoverPending) onDiscover(entryUrl.trim())
            }}
          >
            <EntryUrlCandidatesField />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>
                {t('workspace.cancel')}
              </Button>
              <Button type="submit" disabled={entryUrl.trim() === '' || discoverPending}>
                {discoverPending
                  ? t('workspace.importDiscovering')
                  : t('workspace.importDiscoverAction')}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="grid gap-4">
            {/* 表头行用 div 而非 label 包裹：避免 label 关联改写 Checkbox 的
                可访问名（aria-labelledby 优先于 aria-label，会把计数文案并进名内） */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={selectAll === 'all'}
                indeterminate={selectAll === 'partial'}
                onCheckedChange={(next) =>
                  // 全选集＝全部可勾行，与默认勾选同口径（名称撞车行恒排除）
                  setChecked(next ? defaultCheckedIndexes(groups) : [])
                }
                aria-label={t('workspace.importSelectAll')}
              />
              <span>{t('workspace.importFoundCount', { count: groups.length })}</span>
            </div>
            <ScrollArea className="max-h-64 rounded-md border">
              <ul className="grid gap-1 p-2">
                {groups.map((group, index) => (
                  <li key={`${group.docUrl}#${index}`} className="grid gap-1">
                    <label className="flex items-start gap-2 rounded-sm px-1 py-1.5 hover:bg-accent">
                      <Checkbox
                        checked={checked.includes(index)}
                        onCheckedChange={() => toggleChecked(index)}
                        aria-label={group.name}
                      />
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm">{group.name}</span>
                          {group.nameExists && (
                            <Badge variant="secondary">{t('workspace.importExistsBadge')}</Badge>
                          )}
                          {!group.nameExists && group.urlExists && (
                            <Badge variant="secondary">{t('workspace.importUrlExistsBadge')}</Badge>
                          )}
                        </span>
                        <span className="truncate font-mono text-xs text-muted-foreground">
                          {group.docUrl}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </ScrollArea>
            <DialogFooter>
              <Button variant="ghost" onClick={backToEntry} disabled={importPending}>
                {t('workspace.importBack')}
              </Button>
              <Button
                onClick={() => onImport(checked.map((index) => groups[index]!))}
                disabled={checked.length === 0 || importPending}
              >
                {importPending
                  ? t('workspace.importImporting')
                  : t('workspace.importImportAction', { count: checked.length })}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * 对话框宿主：store 的 dialog 状态分发，mutation 自持（消费方只发信号）。
 * 服务新建与导入的目标工作空间随对话框携带（可对任意空间操作）。
 * 联动职责：重命名同步详情 Tab 标题；删除工作空间时清树选中并关闭
 * 指向该空间的详情 Tab（内容指针悬空即关）。
 */
export function WorkspacesDialogHost() {
  const dialog = useWorkspacesStore((s) => s.dialog)
  const closeDialog = useWorkspacesStore((s) => s.closeDialog)
  const importDiscovered = useWorkspacesStore((s) => s.importDiscovered)
  const setTreeSelectedWorkspace = useWorkspacesStore((s) => s.setTreeSelectedWorkspace)
  const { t } = useI18n()

  const { data: workspaceList } = useWorkspacesQuery()
  const workspaceMutations = useWorkspaceMutations()
  const serviceMutations = useWorkspaceServiceMutations()
  const importMutations = useServiceImportMutations()
  // 导入查重比对目标空间现有服务：仅 import 对话框在场时拉取
  const importWorkspaceId = dialog?.type === 'import' ? dialog.workspaceId : null
  const targetServicesQuery = useWorkspaceServicesQuery(importWorkspaceId)

  /** 详情 Tab 是否开着且指向给定空间（标题 / 关闭联动的判定单点） */
  const detailTabPointsTo = (workspaceId: string): boolean =>
    useTabsStore
      .getState()
      .tabs.some((tab) => tab.id === WORKSPACE_SETTINGS_TAB_ID && tab.key === workspaceId)

  const handleSubmitWorkspace = (name: string, id: string | null): void => {
    if (id === null) {
      workspaceMutations.createMutation.mutate(name, {
        onSuccess: () => closeDialog(),
        onError: (error) => reportError(error),
      })
    } else {
      // 重命名只动名称：BaseUrl 保留现值（其编辑归工作空间详情页）
      const target = workspaceList?.items.find((item) => item.id === id)
      workspaceMutations.renameMutation.mutate(
        { id, name, baseUrl: target?.baseUrl ?? null },
        {
          onSuccess: () => {
            if (detailTabPointsTo(id)) {
              useTabsStore.getState().setTabTitle(WORKSPACE_SETTINGS_TAB_ID, name)
            }
            closeDialog()
          },
          onError: (error) => reportError(error),
        },
      )
    }
  }

  const handleConfirmWorkspaceDelete = (id: string): void => {
    workspaceMutations.deleteMutation.mutate(id, {
      onSuccess: () => {
        // 删的是正在查看的空间：树选中清掉（行已不存在，选中不悬空），
        // 指向该空间的详情 Tab 一并关闭
        if (useWorkspacesStore.getState().treeSelectedWorkspaceId === id) {
          setTreeSelectedWorkspace(null)
        }
        if (detailTabPointsTo(id)) useTabsStore.getState().close(WORKSPACE_SETTINGS_TAB_ID)
        closeDialog()
      },
      onError: (error) => reportError(error),
    })
  }

  const handleSubmitService = (input: {
    name: string
    docUrl: string | null
    id: string | null
    workspaceId: string | null
  }): void => {
    if (input.id === null) {
      if (input.workspaceId === null) return
      serviceMutations.createMutation.mutate(
        { workspaceId: input.workspaceId, name: input.name, docUrl: input.docUrl },
        {
          onSuccess: () => closeDialog(),
          onError: (error) => reportError(error),
        },
      )
    } else {
      serviceMutations.updateMutation.mutate(
        { id: input.id, name: input.name, docUrl: input.docUrl },
        {
          onSuccess: () => closeDialog(),
          onError: (error) => reportError(error),
        },
      )
    }
  }

  const handleConfirmServiceDelete = (id: string): void => {
    serviceMutations.deleteMutation.mutate(id, {
      onSuccess: () => closeDialog(),
      onError: (error) => reportError(error),
    })
  }

  const handleDiscover = (workspaceId: string, entryUrl: string): void => {
    importMutations.discoverMutation.mutate(
      { workspaceId, entryUrl },
      {
        onSuccess: (dto) => {
          const annotated = annotateImportGroups(dto.groups, targetServicesQuery.data ?? [])
          importDiscovered(annotated, defaultCheckedIndexes(annotated))
        },
        // 失败留在输入步：地址已保留，便于修正后重试
        onError: (error) => reportError(error),
      },
    )
  }

  const handleImport = (workspaceId: string, groups: readonly ImportGroupCheck[]): void => {
    importMutations.createMutation.mutate(
      { workspaceId, groups },
      {
        onSuccess: () => closeDialog(),
        onError: (error) => reportError(error),
      },
    )
  }

  switch (dialog?.type) {
    case 'ws-new':
    case 'ws-rename':
      return (
        <WorkspaceFormDialog
          state={dialog}
          onClose={closeDialog}
          submitPending={
            workspaceMutations.createMutation.isPending ||
            workspaceMutations.renameMutation.isPending
          }
          onSubmit={(name) =>
            handleSubmitWorkspace(name, dialog.type === 'ws-rename' ? dialog.id : null)
          }
        />
      )
    case 'ws-delete':
      return (
        <DeleteConfirmDialog
          title={t('workspace.wsDeleteTitle')}
          description={t('workspace.wsDeleteDescription', { name: dialog.name })}
          confirmLabel={t('workspace.wsDeleteConfirm')}
          onClose={closeDialog}
          confirmPending={workspaceMutations.deleteMutation.isPending}
          onConfirm={() => handleConfirmWorkspaceDelete(dialog.id)}
        />
      )
    case 'service-new':
    case 'service-edit':
      return (
        <ServiceFormDialog
          state={dialog}
          onClose={closeDialog}
          submitPending={
            serviceMutations.createMutation.isPending || serviceMutations.updateMutation.isPending
          }
          onSubmit={(name, docUrl) =>
            handleSubmitService({
              name,
              docUrl,
              id: dialog.type === 'service-edit' ? dialog.id : null,
              workspaceId: dialog.type === 'service-new' ? dialog.workspaceId : null,
            })
          }
        />
      )
    case 'service-delete':
      return (
        <DeleteConfirmDialog
          title={t('workspace.serviceDeleteTitle')}
          description={t('workspace.serviceDeleteDescription', { name: dialog.name })}
          confirmLabel={t('workspace.serviceDeleteConfirm')}
          onClose={closeDialog}
          confirmPending={serviceMutations.deleteMutation.isPending}
          onConfirm={() => handleConfirmServiceDelete(dialog.id)}
        />
      )
    case 'import':
      return (
        <ImportDialog
          onClose={closeDialog}
          onDiscover={(entryUrl) => handleDiscover(dialog.workspaceId, entryUrl)}
          onImport={(groups) => handleImport(dialog.workspaceId, groups)}
          discoverPending={importMutations.discoverMutation.isPending}
          importPending={importMutations.createMutation.isPending}
        />
      )
    default:
      return null
  }
}
