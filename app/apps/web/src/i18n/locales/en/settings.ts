/**
 * 设置面板：6 组信息架构的组名、设置行与动作文案。
 */
export const settings = {
  title: 'Settings',
  description: 'App preferences and feature configuration',
  searchPlaceholder: 'Search settings…',

  navGeneral: 'General',
  navGeneralDesc: 'Theme, language, close',
  navKeybindings: 'Keybindings',
  navKeybindingsDesc: 'Customize command shortcuts',
  navHttp: 'HTTP',
  navHttpDesc: 'Timeout, redirects, TLS and proxy',
  navBackup: 'Backup',
  navBackupDesc: 'Backup and restore',
  navDeveloper: 'Developer',
  navDeveloperDesc: 'Diagnostics and debugging tools',
  advancedTitle: 'Advanced',
  /** 通用组「同步」小节标题（并行拉取偏好的独立视觉块） */
  syncSectionTitle: 'Sync',
  cliLabel: 'Command line interface',
  cliDescription: 'Interact with Apilot from the command line',
  cliDialogTitle: 'Set up the CLI for your terminal',
  cliDialogDescription: 'Register apilot in PATH so the command works from any terminal location',
  cliSkip: 'Skip',
  cliRegister: 'Register',
  cliRegistering: 'Registering…',
  cliRegisteredToast: 'Registered. Restart your terminal for it to take effect',
  cliRegisteredDevToast:
    'Registered the dev build directory. Restart your terminal to apply (re-register after installing a release build)',
  cliRetry: 'Retry',
  cliCancel: 'Cancel',
  cliStatusVersion: 'Version',
  cliStatusPath: 'Path',
  cliStatusPathEnv: 'PATH',
  cliCopyPath: 'Copy CLI path',
  cliStatusLoading: 'Checking…',
  cliStatusFailed: 'Could not get CLI status',
  cliBinaryUnavailable: 'CLI binary is unavailable. Repair the installation or reinstall the app',
  cliDevBuildWarning: 'Development build directory. Re-register after installing a release build',
  cliPathRegistered: 'Registered',
  cliPathUnregistered: 'Not registered',
  cliShadowedUnregistered: 'The apilot in your terminal comes from {dir}',
  cliShadowedRegistered:
    'Your terminal resolves apilot from {dir} first. Copy the CLI path to run it directly',
  cliStaleHint:
    'PATH also has stale entries containing apilot.exe (left over from an old install; harmless)',
  navAbout: 'About',
  navAboutDesc: 'Version and license',

  searchNoResults: 'No matching settings',

  // 通用组（主题 / 强调色 / 界面语言 / 关闭按钮行为，按小节顺序）
  themeLabel: 'Theme',
  themeDesc: 'Choose light, dark, or follow the system',
  themeLight: 'Light',
  themeDark: 'Dark',
  themeSystem: 'Follow system',
  themeSystemResolved: 'System resolves to: {value}',
  accentLabel: 'Accent color',
  accentDesc: 'Instant switching of the UI primary color',
  accentIndigo: 'Indigo',
  accentTeal: 'Teal',
  accentViolet: 'Violet',
  accentOrange: 'Orange',
  accentRose: 'Rose',
  accentGraphite: 'Graphite',
  languageLabel: 'UI language',
  languageDesc: 'Applies instantly, no restart needed',
  languageZh: '中文',
  languageEn: 'English',
  languageSystem: 'Follow system',
  languageResolved: 'Resolves to: {value}',
  closeBehaviorLabel: 'Close button behavior',
  closeBehaviorDesc: 'What happens when the window close button is clicked',
  closeBehaviorAsk: 'Ask every time',
  closeBehaviorTray: 'Minimize to tray',
  closeBehaviorExit: 'Exit the app',

  // 关闭确认弹窗（ask 态关闭请求时呈现；
  // Esc / 点击外部＝取消，不绑定动作）
  closeConfirmTitle: 'Close APilot?',
  closeConfirmDesc:
    'Choose what the close button does; you can change it later under Settings → General → Close button behavior.',
  closeConfirmTray: 'Minimize to tray',
  closeConfirmExit: 'Exit the app',
  closeConfirmRemember: 'Remember my choice',

  httpTimeoutLabel: 'Timeout',
  httpTimeoutDesc: 'Maximum time to wait for a response before failing the request',
  httpTimeoutUnlimited: 'No limit',
  httpTimeoutOption: '{seconds}s',
  httpRedirectLabel: 'Follow redirects',
  httpRedirectDesc: 'Follow 3xx redirects automatically (up to 10)',
  httpTlsLabel: 'Verify TLS certificates',
  httpTlsDesc: 'When off, self-signed or invalid certificates are accepted',
  httpProxyLabel: 'Proxy',
  httpProxyDesc: 'Send requests through a proxy; supports http / https / socks5',
  httpProxyNone: 'No proxy',
  httpProxyCustom: 'Custom',
  httpProxyUrlLabel: 'Proxy address',
  httpProxyUrlPlaceholder: 'socks5://127.0.0.1:1080',

  // 备份组（手动导出 / 恢复）
  backupExport: 'Export backup',
  backupExportDesc: 'Export all data into a single backup archive containing plaintext credentials',
  backupExportDone: 'Backup exported ({size}): {path}',
  backupRestore: 'Restore backup',
  backupRestoreDesc: 'Restore data from a backup archive; takes effect after restart',
  backupRestoreConfirmTitle: 'Restore this backup?',
  backupRestoreConfirmDesc:
    'Restoring rolls workspaces, endpoints, variables and the rest of your data back to the backup point; settings and request history are kept. This cannot be undone — consider exporting the current data first. A restart is required afterwards.',
  backupRestoreConfirmAction: 'Restore',
  backupCancel: 'Cancel',
  // 恢复暂存后的重启确认模态：显式化「必须重启才继续」
  // 与暂存窗口期的写入丢失风险
  backupRestartTitle: 'Restore staged',
  backupRestartDesc:
    'It takes effect after the app restarts. Data written between now and the restart will be replaced by the backup contents — restart soon.',
  backupRestartAcknowledge: 'Got it',
  backupRestartNow: 'Restart now',

  devModeLabel: 'Developer mode',
  devModeDesc: 'F12 opens DevTools when enabled',
  // 通用组「同步」小节：同步向导的并行拉取偏好
  // （全局记忆；调度在开始同步时读取）
  parallelFetchLabel: 'Fetch in parallel',
  parallelFetchDesc: 'Fetch several services at once, the rest queued; off fetches them one by one',
  parallelFetchConcurrencyLabel: 'Parallel fetch count',
  parallelFetchConcurrencyDesc: 'Max services fetched at the same time',
  // 开发者组（日志、诊断与更新源）
  logLevelLabel: 'Log level',
  logLevelDesc: 'Minimum level written to log files and the diagnostic buffer',
  copyDiagnostics: 'Copy diagnostics',
  workbenchDiagnostics: 'Workbench diagnostics',
  workbenchDiagnosticsDesc: 'Open tab count: {tabs}, registered commands: {commands}',
  copyDiagnosticsDesc: 'Version, system and runtime summary',
  copyDiagnosticsDone: 'Diagnostics copied',
  copyDiagnosticsFailed: 'Copy failed; copy manually instead',
  openLogDir: 'Open log directory',
  openLogDirDesc: 'Where the rolling log files live',
  logDirLabel: 'Log directory',
  logDirChange: 'Change folder',
  logDirReset: 'Reset to default',
  logDirRestart: 'Log directory updated; restart the app to apply',
  updateSourceLabel: 'Update source',
  updateSourceDesc: 'Where software updates come from (unrelated to API sync)',
  updateSourceFolder: 'Folder',
  updateSourceCloud: 'Cloud',
  updateSourceChoose: 'Choose folder',
  updateSourcePathPlaceholder: 'e.g. \\\\server\\public\\apilot-updates',
  updateSourceSave: 'Save',
  updateSourceNone: 'Not configured',
  updateSourceSaved: 'Update source saved',
  updateSourceBaseUrl: 'Repository URL',
  updateSourceBaseUrlDesc: 'Leave blank to use the default official repository',
  updateSourceMirrorPrefix: 'Mirror prefix',
  updateSourceMirrorPrefixDesc:
    'Leave blank for direct access; set a mirror prefix (ending with /) to speed up downloads',
  updateSourceUrlInvalid: 'Invalid URL; must start with http:// or https://',

  versionLabel: 'Version',
  buildDebug: 'Debug build',
  buildRelease: 'Release build',
  checkUpdates: 'Check for updates',
  checkUpdatesChecking: 'Checking…',
  checkUpdateAvailable: 'New version {version} found; grab the installer from the update source',
  checkUpdateAvailableCloud: 'New version {version} found; ready to download and install',
  checkUpdateDowngradeAvailable:
    'Rollback version {version} found; the update source now points to it and a downgrade install is possible',
  checkUpdateUpToDate: 'You are on the latest version',
  checkUpdateNotConfigured:
    'No update source configured: enable developer mode and set it under Developer → Update source',
  checkUpdateUnreachable: 'Update source is unreachable; check the folder or network',
  checkUpdateInvalidManifest:
    'Update source manifest is invalid or lacks the current platform entry',
  autoCheckUpdates: 'Check for updates automatically',
  autoCheckUpdatesDesc: 'Check the update source for new versions after startup',
  // 更新下载流程（发现新版自动下载；进度区与状态横幅呈现）
  updateDownloadAction: 'Download',
  updateConnecting: 'Connecting to the download source…',
  updateWaitingData: 'Waiting for data…',
  updateDownloading: 'Downloading v{version}',
  updateDownloadingDowngrade: 'Downloading rollback version v{version}',
  updatePreparing: 'Verifying and preparing the install…',
  updateEtaSoon: 'Almost done',
  updateEtaSeconds: 'About {seconds} s left',
  updateEtaMinutes: 'About {minutes} min left',
  updateCancelDownload: 'Cancel',
  updateCancelled: 'Download of v{version} cancelled',
  updateDownloadFailed:
    'Download of v{version} failed: the network dropped or the update source is unreachable',
  updateVerifyFailed: 'The installer failed verification and this download was discarded',
  updateRetry: 'Retry',
  updateRetryDownload: 'Download again',
  updateRollbackToVersion: 'Roll back to this version',
  updateDowngradeBadge:
    'Rollback to {version} available; a downgrade install replaces the current version',
  updateVerified: 'v{version} downloaded and verified',
  updateInstalling: 'Launching the installer; the app will close…',
  updateReadyTitle: 'Update ready',
  updateReadyDesc:
    'v{version} has been downloaded and verified. Restart now to install? The app will close — reopen it once the installer finishes.',
  updateInstallNow: 'Install now',
  updateLater: 'Later',
  updateRollbackReadyTitle: 'Rollback ready',
  updateRollbackReadyDesc:
    'Rollback package v{version} has been downloaded and verified. Restart now and roll back to this version? The app will close; please reopen it once the rollback completes.',
  updateRollbackNow: 'Roll back now',
  updateReadyWaiting: 'v{version} is downloaded and verified; restart to finish the install',
  updateRollbackReadyWaiting:
    'Rollback package v{version} is ready: install any time in this session; it must be downloaded again after a restart',
  updateCompletedToast: 'Successfully updated to v{version}',
  updateInstallFailed: 'The previous install (v{version}) did not complete; you can retry',
  licenseLink: 'License',
  docsLink: 'Docs',
  changelogTitle: 'Changelog',
  changelogNew: 'New',
  changelogImproved: 'Improved',
  changelogFixed: 'Fixed',
  changelogV090Date: '2026-11',
  changelogV090Intro: 'A Windows-first desktop API debugging and testing tool.',
  changelogV090Item1:
    'HTTP debugging: header, query and path parameters; JSON, form and file-upload bodies; cURL import and export.',
  changelogV090Item2:
    'Environment variables: organized by category and effective once active; reference them with {{name}}, with suggestions and hover resolution.',
  changelogV090Item3:
    'Workspaces and API sync: multiple workspaces and services; Swagger 2.0 / OpenAPI 3.0 document sync.',
  changelogV090Item4:
    'Visual workflows: compose multi-step API flows on a canvas; request, extract, set-variable, condition, parallel, assert and retry nodes.',
  changelogV090Item5:
    "CLI and Agent skill: the CLI reads and runs the current workspace's endpoints and workflows from any terminal; an Agent skill for coding agents is included.",
  changelogV090Item6:
    'In-app updates: check via Settings › About › Check for updates; update packages are signature-verified, and a mirror prefix can speed up downloads.',
  // v0.9.1 条目摘编自该版 release 说明（导语按语言各留一句）
  changelogV091Date: '2026-11',
  changelogV091Intro: 'Experience fixes from real-world feedback after v0.9.0.',
  changelogV091Item1:
    'Installer icon: the installer and uninstaller now use the app icon; if old shortcuts still show the previous icon, reinstalling restores it.',
  changelogV091Item2:
    'Sync body scaffolding: arrays scaffold from their first element, nested objects no longer lose keys or fall back to null, and array request bodies scaffold correctly; the document example is preferred and already-filled content stays as-is.',
  changelogV091Item3:
    'Copyable API docs examples: request/response and parameter example values support text selection and a hover copy button.',
  changelogV091Item4:
    'History detail formatting: JSON request/response bodies render indented and are selectable for copying.',
  changelogV091Item5:
    'Long-text dialogs: cURL import, batch variable add, variable import and extractor node batch editing no longer stretch with long content; overflowing content scrolls internally.',
  changelogV091Item6:
    'Workflow input cursor: editing in the middle of the text no longer jumps the cursor to the end (body overrides, node names and override rows).',
  changelogV091Item7:
    'Close button behavior: closing the window can minimize to tray or quit the app, with the choice remembered; change it later under Settings › General › Close button behavior.',
  changelogV091Item8:
    'System tray: a resident tray icon; a single click brings up the main window, and the menu can show or quit the app.',
  changelogV091Item9:
    'Single instance: launching again no longer opens a second instance; the existing window is brought up instead.',
  // v0.9.2 条目与本版 release 说明同源；
  // 键序按徽章类型分组排列
  changelogV092Date: '2026-11',
  changelogV092Intro:
    'Feature batch focused on CLI integration and the response snapshot window after v0.9.1.',
  changelogV092Item1:
    'CLI body flags: apilot api run gains --body-file (request body read from a file) and --form / --form-file (form fields and file uploads); long bodies and file uploads no longer depend on terminal escaping.',
  changelogV092Item2:
    'Agent skill: added PowerShell quoting guidance — pass inline JSON with double quotes outside and single quotes inside; write the body to a file via --body-file only when it is reused across runs.',
  changelogV092Item3:
    'Response snapshot window: the response body toolbar gains a "Float" action that pops the current response into a separate always-on-top window; content is editable with one-click JSON formatting, and position and size are remembered; the snapshot is a fixed copy of the moment it was popped and does not follow the main window.',
  changelogV092Item4:
    'CLI workspace selection: with --workspace set, endpoint lookup, base_url, variables and auth all resolve from the selected workspace, so requests no longer hit the wrong target.',
  changelogV092Item5:
    "CLI body content type: when --body / --body-file overrides the request body, Content-Type automatically follows the endpoint's saved body type (an XML endpoint is no longer sent as plain text).",
  // v0.9.3 条目与本版 release 说明同源；
  // 键序按徽章类型分组排列
  changelogV093Date: '2026-11',
  changelogV093Intro:
    'Feature batch focused on workbench interaction, API sync and the update experience after v0.9.2.',
  changelogV093Item1:
    'Tab drag reorder: drag a tab to move it; the order is restored with the session.',
  changelogV093Item2:
    'Entry URL candidates: when importing services in bulk, click the icon at the left of the input to open the candidate list — pick one to fill the input, or add and remove entries; candidates are saved globally and kept after restart.',
  changelogV093Item3:
    'Parallel sync fetch: enable it under Settings › General › Sync to let the sync wizard fetch multiple services at once; the parallel fetch count can be set from 1 to 8 (default 4).',
  changelogV093Item4:
    'In-app update progress: once a new version is found it downloads automatically, with a ring showing the percentage, downloaded size, speed and time remaining; cancel while connecting or downloading, retry after a failure, then install or postpone when ready.',
  changelogV093Item5:
    'Update source defaults to the cloud: a fresh install uses the cloud update source and checks for updates automatically; change it under Settings › Developer › Update source. The startup update notice carries a Download action that starts the download.',
  changelogV093Item6:
    'Settings groups: Appearance and Language move into General, leaving six groups — General, Keybindings, HTTP, Backup, Developer and About.',
  changelogV093Item7:
    "Removed endpoints in sync: when a sync removes an endpoint, its open tabs close automatically; the endpoint's data and request history are kept.",
  changelogV093Item8:
    'File upload endpoints in sync: after syncing a multipart endpoint, the form-data envelope and its fields are filled in, the endpoint opens on the Body tab, and a file can be picked and sent directly.',
  changelogV093Item9:
    'Bulk import and sync fetch: entering an OpenAPI / Swagger document URL directly is now recognized correctly (it used to be mistaken for the site root); when the document URL returns a web page, the message says so plainly instead of showing a raw parsing error.',
  changelogV093Item10:
    'Bulk-add variables dialog: pasting long text no longer stretches the dialog; content scrolls inside.',
  // v0.9.4 条目与本版 release 说明同源；
  // 键序按徽章类型分组排列
  changelogV094Date: '2026-11',
  changelogV094Intro:
    'This release adds CLI workflow and workspace commands, and polishes sync, update download and interface copy after v0.9.3.',
  changelogV094Item1:
    'CLI workflow save: workflow save writes a whole graph back from JSON; a file path, a bare JSON graph or a data object are all accepted; sensitive rows are mask-protected, with --show-secrets to reveal them.',
  changelogV094Item2:
    'CLI workspace list: project list prints a workspace summary and list, with * marking the current workspace; --json gives structured output.',
  changelogV094Item3:
    'Skippable sync queue: queued services in the sync wizard can be skipped, and skipped rows show a neutral "Skipped"; reopening the wizard waits for the previous fetch to exit before starting again, so it no longer races ahead.',
  changelogV094Item4:
    'Stalled download indicator: when an in-app update download stalls, the time remaining and speed are hidden; they come back once progress resumes.',
  changelogV094Item5:
    'Reduced motion: with the system\'s "reduce motion" setting on, entrance animations degrade across the app — movement and scaling drop to zero while fades are kept.',
  changelogV094Item6:
    'Shorter interface copy: interface copy across the app is shorter and more accurate, and is no longer truncated.',
  changelogV094Item7:
    'urlencoded sync envelope: after syncing a urlencoded endpoint, its request body is generated in urlencoded form instead of being laid out as form-data; endpoints synced before are not affected.',
  changelogV094Item8:
    'Key-value table narrow-column scroll: the key-value editor scrolls horizontally in narrow columns, keeping the value and description columns readable.',
  // v0.9.5 条目与本版 release 说明同源
  changelogV095Date: '2026-12',
  changelogV095Intro:
    'This release focuses on sync after v0.9.4: endpoint docs and request bodies now follow the document order, and open tabs update right after a sync.',
  changelogV095Item1:
    'Endpoint doc field order: after sync, endpoint docs and JSON request bodies follow the order declared in the document instead of alphabetical order.',
  changelogV095Item2:
    'Existing endpoints update automatically: after the upgrade, synced endpoints follow the document order too, with filled values untouched; newly synced endpoints are listed in document order in the tree.',
  changelogV095Item3:
    'Open tabs follow sync: once a sync is applied, open endpoint tabs reflect the document changes right away, with request body fields added or removed and filled values kept.',
  changelogV095Item4:
    'Cancelled rows in the sync wizard: services cancelled during the run also show "Cancelled" in the compare step, instead of a red "Skipped".',
} as const
