/**
 * 设置面板：6 组信息架构的组名、设置行与动作文案。
 */
export const settings = {
  title: '设置',
  description: '应用偏好与功能配置',
  searchPlaceholder: '搜索设置…',

  // 6 组导航（组名 + 描述）
  navGeneral: '通用',
  navGeneralDesc: '主题、语言与关闭行为',
  navKeybindings: '快捷键',
  navKeybindingsDesc: '命令键位自定义',
  navHttp: 'HTTP',
  navHttpDesc: '超时、重定向、TLS 与代理',
  navBackup: '备份',
  navBackupDesc: '导出与恢复全部数据',
  navDeveloper: '开发者',
  navDeveloperDesc: '诊断与调试工具',
  advancedTitle: '高级',
  /** 通用组「同步」小节标题（同步向导并行拉取偏好的独立视觉块） */
  syncSectionTitle: '同步',
  cliLabel: '命令行界面',
  cliDescription: '允许从命令行与 Apilot 交互',
  cliDialogTitle: '设置CLI以在终端中使用',
  cliDialogDescription: '将 apilot 注册到 PATH，在终端任意位置都能直接使用',
  cliSkip: '跳过',
  cliRegister: '注册',
  cliRegistering: '注册中…',
  cliRegisteredToast: '已注册，重启终端后生效',
  cliRegisteredDevToast: '已注册开发构建目录，重启终端后生效（正式安装后请重新注册）',
  cliRetry: '重试',
  cliCancel: '取消',
  // CLI 状态块（开关行下方恒显三行：版本 / 路径 / PATH）
  cliStatusVersion: '版本',
  cliStatusPath: '路径',
  cliStatusPathEnv: 'PATH',
  cliCopyPath: '复制 CLI 路径',
  cliStatusLoading: '检测中…',
  cliStatusFailed: '无法获取 CLI 状态',
  cliBinaryUnavailable: 'CLI 二进制不可用，修复安装或重装应用',
  cliDevBuildWarning: '开发构建目录，正式安装后需重新注册',
  cliPathRegistered: '已注册',
  cliPathUnregistered: '未注册',
  cliShadowedUnregistered: '终端的 apilot 来自 {dir}',
  cliShadowedRegistered: '终端优先解析到 {dir}，如需立即使用可复制 CLI 路径执行',
  cliStaleHint: '注册表另有含 apilot.exe 的失效条目（旧安装遗留，无害）',
  navAbout: '关于',
  navAboutDesc: '版本与许可信息',

  // 搜索无命中（导航空态与内容回落共用）
  searchNoResults: '没有匹配的设置项',

  // 通用组（主题 / 强调色 / 界面语言 / 关闭按钮行为，行序与组内一致）
  themeLabel: '主题',
  themeDesc: '选择浅色、深色或跟随系统',
  themeLight: '浅色',
  themeDark: '深色',
  themeSystem: '跟随系统',
  themeSystemResolved: '当前跟随系统解析为：{value}',
  accentLabel: '强调色',
  accentDesc: '界面主色即时切换',
  accentIndigo: '靛蓝',
  accentTeal: '青碧',
  accentViolet: '紫罗兰',
  accentOrange: '橙',
  accentRose: '玫红',
  accentGraphite: '石墨',
  languageLabel: '界面语言',
  languageDesc: '切换即时生效，无需重启',
  languageZh: '中文',
  languageEn: 'English',
  languageSystem: '跟随系统',
  languageResolved: '当前解析为：{value}',
  closeBehaviorLabel: '关闭按钮行为',
  closeBehaviorDesc: '点击窗口关闭按钮时的动作',
  closeBehaviorAsk: '每次询问',
  closeBehaviorTray: '最小化到托盘',
  closeBehaviorExit: '退出应用',

  // 关闭确认弹窗（ask 态关闭请求时呈现；两动作外 Esc / 点外＝取消）
  closeConfirmTitle: '要关闭 APilot 吗？',
  closeConfirmDesc: '选择点击关闭按钮后的动作；之后可在设置的「通用 → 关闭按钮行为」中修改。',
  closeConfirmTray: '最小化到托盘',
  closeConfirmExit: '退出应用',
  closeConfirmRemember: '记住我的选择',

  // HTTP 组
  httpTimeoutLabel: '超时',
  httpTimeoutDesc: '请求等待响应的时间上限，超时按失败终止',
  httpTimeoutUnlimited: '不限制',
  httpTimeoutOption: '{seconds} 秒',
  httpRedirectLabel: '跟随重定向',
  httpRedirectDesc: '自动跟随 3xx 重定向（最多 10 次）',
  httpTlsLabel: '校验 TLS 证书',
  httpTlsDesc: '关闭后接受自签名或无效证书',
  httpProxyLabel: '代理',
  httpProxyDesc: '经代理服务器发送请求，地址支持 http / https / socks5',
  httpProxyNone: '不使用',
  httpProxyCustom: '自定义',
  httpProxyUrlLabel: '代理地址',
  httpProxyUrlPlaceholder: 'socks5://127.0.0.1:1080',

  // 备份组（手动导出 / 恢复）
  backupExport: '导出备份',
  backupExportDesc: '把全部数据导出为单个备份包，内含明文凭据',
  backupExportDone: '备份已导出（{size}）：{path}',
  backupRestore: '恢复备份',
  backupRestoreDesc: '从备份包恢复数据，重启应用后生效',
  backupRestoreConfirmTitle: '恢复此备份？',
  backupRestoreConfirmDesc:
    '恢复将把工作空间、接口、变量等数据整体回滚到备份时点，设置与请求历史保留。操作不可撤销，建议先导出当前数据。确认后需重启应用生效。',
  backupRestoreConfirmAction: '确认恢复',
  backupCancel: '取消',
  // 暂存成功后的重启确认模态：显式化「必须重启才继续」与窗口期写入丢失风险
  backupRestartTitle: '恢复已暂存',
  backupRestartDesc: '重启应用后生效；暂存后到重启前的数据写入将被备份内容替换，请尽快重启。',
  backupRestartAcknowledge: '知道了',
  backupRestartNow: '立即重启',

  // 开发者组（开发者模式）
  devModeLabel: '开发者模式',
  devModeDesc: '开启后按 F12 打开 DevTools',
  // 通用组「同步」小节：同步向导并行拉取偏好（全局记忆；调度在开始同步时读取）
  parallelFetchLabel: '并行拉取',
  parallelFetchDesc: '开启后同时拉取多个服务，其余排队；关闭则逐个拉取',
  parallelFetchConcurrencyLabel: '并行拉取数',
  parallelFetchConcurrencyDesc: '同一时刻拉取的服务数上限',
  // 开发者组（日志、诊断与更新源）
  logLevelLabel: '日志级别',
  logLevelDesc: '写入日志文件与诊断缓冲的最低级别',
  copyDiagnostics: '复制诊断信息',
  workbenchDiagnostics: '工作台诊断',
  workbenchDiagnosticsDesc: '当前打开标签页数：{tabs}，注册命令数：{commands}',
  copyDiagnosticsDesc: '版本、系统与运行环境摘要',
  copyDiagnosticsDone: '诊断信息已复制',
  copyDiagnosticsFailed: '复制失败，请手动复制',
  openLogDir: '打开日志目录',
  openLogDirDesc: '滚动日志文件的存放位置',
  logDirLabel: '日志目录',
  logDirChange: '更改目录',
  logDirReset: '恢复默认',
  logDirRestart: '日志目录已更新，重启应用后生效',
  updateSourceLabel: '更新源',
  updateSourceDesc: '软件版本更新的来源渠道（与接口同步无关）',
  updateSourceFolder: '文件夹',
  updateSourceCloud: '云服务',
  updateSourceChoose: '选择目录',
  updateSourcePathPlaceholder: '例如 \\\\server\\public\\apilot-updates',
  updateSourceSave: '保存',
  updateSourceNone: '未配置',
  updateSourceSaved: '更新源已保存',
  updateSourceBaseUrl: '仓库地址',
  updateSourceBaseUrlDesc: '留空使用默认官方仓库地址',
  updateSourceMirrorPrefix: '镜像前缀',
  updateSourceMirrorPrefixDesc: '留空直连官方源；可填镜像前缀（以 / 结尾）加速访问',
  updateSourceUrlInvalid: '地址无效，需以 http:// 或 https:// 开头',

  // 关于组
  versionLabel: '版本',
  buildDebug: '调试构建',
  buildRelease: '正式构建',
  checkUpdates: '检查更新',
  checkUpdatesChecking: '检查中…',
  checkUpdateAvailable: '发现新版本 {version}，可在更新源获取安装包',
  checkUpdateAvailableCloud: '发现新版本 {version}，可下载安装',
  checkUpdateDowngradeAvailable: '发现可回滚版本 {version}，可降级安装（当前更新源已指回该版本）',
  checkUpdateUpToDate: '当前已是最新版本',
  checkUpdateNotConfigured: '尚未配置更新源：开启开发者模式后在「开发者 → 更新源」配置',
  checkUpdateUnreachable: '更新源不可达，请检查目录或网络',
  checkUpdateInvalidManifest: '更新源清单无效或缺少当前平台条目',
  autoCheckUpdates: '自动检查更新',
  autoCheckUpdatesDesc: '启动后自动检查更新源的新版本',
  // 更新下载流程（检查发现新版自动下载；进度区与状态横幅呈现）
  updateDownloadAction: '下载',
  updateConnecting: '正在连接下载源…',
  updateWaitingData: '等待接收数据…',
  updateDownloading: '正在下载 v{version}',
  updateDownloadingDowngrade: '正在下载回滚版本 v{version}',
  updatePreparing: '正在校验并准备安装…',
  updateEtaSoon: '即将完成',
  updateEtaSeconds: '剩余约 {seconds} 秒',
  updateEtaMinutes: '剩余约 {minutes} 分钟',
  updateCancelDownload: '取消',
  updateCancelled: '已取消下载 v{version}',
  updateDownloadFailed: '下载 v{version} 失败：网络中断或更新源不可达',
  updateVerifyFailed: '安装包校验未通过，已丢弃本次下载',
  updateRetry: '重试',
  updateRetryDownload: '重新下载',
  updateRollbackToVersion: '回滚到此版本',
  updateDowngradeBadge: '可回滚到 {version}，降级安装会覆盖当前版本',
  updateVerified: 'v{version} 下载完成，校验通过',
  updateInstalling: '正在启动安装，应用即将关闭…',
  updateReadyTitle: '更新已就绪',
  updateReadyDesc:
    'v{version} 已下载并通过校验。要立即重启并安装吗？应用将关闭，安装完成后请重新打开。',
  updateInstallNow: '立即安装',
  updateLater: '稍后',
  updateRollbackReadyTitle: '回滚已就绪',
  updateRollbackReadyDesc:
    'v{version} 回滚包已下载并通过校验。要立即重启并回滚到该版本吗？应用将关闭，回滚完成后请重新打开。',
  updateRollbackNow: '立即回滚',
  updateReadyWaiting: 'v{version} 已下载并通过校验，重启后完成安装',
  updateRollbackReadyWaiting: '回滚包 v{version} 已就绪：本次会话内可随时安装，重启后需重新下载',
  updateCompletedToast: '已成功更新到 v{version}',
  updateInstallFailed: '上次安装（v{version}）未完成，可重新安装',
  licenseLink: '开源许可',
  docsLink: '文档',
  changelogTitle: '更新日志',
  changelogNew: '新增',
  changelogImproved: '改进',
  changelogFixed: '修复',
  changelogV090Date: '2026-11',
  changelogV090Intro: 'Windows 优先的桌面 API 调试与接口测试工具。',
  changelogV090Item1:
    'HTTP 调试：支持 header / query / path 参数，JSON、表单与文件上传请求体，cURL 导入导出。',
  changelogV090Item2:
    '环境变量：按分类组织、激活即生效；输入 {{name}} 即可引用，带联想与悬停解析。',
  changelogV090Item3:
    '工作空间与接口同步：多工作空间、多服务管理；Swagger 2.0 / OpenAPI 3.0 文档同步。',
  changelogV090Item4:
    '可视化工作流：在画布上编排多步接口流程；提供请求、提取、变量赋值、条件、并行、断言、重试等节点。',
  changelogV090Item5:
    'CLI 与 Agent skill：CLI 可在任意终端读取并执行当前工作空间的接口与工作流，另附 Agent skill 供编码代理使用。',
  changelogV090Item6:
    '应用内更新：可在 设置 › 关于 › 检查更新；更新包经签名校验，可配置镜像前缀加速下载。',
  // v0.9.1 条目摘编自该版 release 说明（导语按语言各留一句）
  changelogV091Date: '2026-11',
  changelogV091Intro: '0.9.0 发布后实测反馈的体验修复批次。',
  changelogV091Item1: '安装器图标：安装与卸载器改用应用图标；旧快捷方式图标未更新时重装即可恢复。',
  changelogV091Item2:
    '同步请求体铺底：数组按首元素生成骨架，嵌套对象不再丢键或落 null，数组请求体可正常生成；优先采用文档示例，已填写的内容保持原样。',
  changelogV091Item3: '接口文档示例可复制：请求体/响应与参数示例值支持划选复制与悬浮复制按钮。',
  changelogV091Item4: '历史详情格式化：JSON 请求/响应以缩进格式展示，可划选复制。',
  changelogV091Item5:
    '长文本输入弹窗：cURL 导入、变量批量添加、变量导入与提取节点批量编辑不再被长内容撑大，超出后内部滚动。',
  changelogV091Item6:
    '工作流输入光标：在文本中间编辑时光标不再跳到末尾（Body 覆写、节点名称与覆写行）。',
  changelogV091Item7:
    '关闭按钮行为：关闭窗口时可选「最小化到托盘」或「退出应用」，可记住选择；可在 设置 › 通用 › 关闭按钮行为 中修改。',
  changelogV091Item8: '系统托盘：常驻托盘图标，单击唤起主窗口，菜单可显示或退出应用。',
  changelogV091Item9: '防双开：重复启动不再开启第二个实例，自动唤起已有窗口。',
  // v0.9.2 条目与本版 release 说明同源；键序＝徽章分组排列
  changelogV092Date: '2026-11',
  changelogV092Intro: '0.9.1 发布后聚焦 CLI 集成与响应快照窗的功能批次。',
  changelogV092Item1:
    'CLI 请求体旗标：apilot api run 新增 --body-file（请求体取自文件）与 --form / --form-file（表单字段与文件上传），长请求体与文件上传不再依赖终端转义。',
  changelogV092Item2:
    'Agent skill：补充 PowerShell 引号指引——内联 JSON 外层用双引号、内层用单引号直接传，需要重复利用的请求体才写入文件走 --body-file。',
  changelogV092Item3:
    '响应快照窗：响应 Body 工具栏新增「悬浮」，把当前响应弹成独立置顶小窗；内容可编辑、可一键格式化 JSON，位置大小可记忆；快照为弹出时的定格副本，不随主窗口变化。',
  changelogV092Item4:
    'CLI 工作空间指定：--workspace 指定空间时，接口定位、base_url、变量与认证全链改从指定空间取数，不再出现请求发错目标。',
  changelogV092Item5:
    'CLI 请求体类型：--body / --body-file 覆写请求体时，Content-Type 自动沿用接口保存的请求体类型（如 XML 接口不再被当作纯文本发送）。',
  // v0.9.3 条目与本版 release 说明同源；键序＝徽章分组排列
  changelogV093Date: '2026-11',
  changelogV093Intro: '0.9.2 发布后聚焦工作台交互、接口同步与更新体验的功能批次。',
  changelogV093Item1: '标签页拖拽排序：拖动标签页即可调整顺序；顺序随会话恢复。',
  changelogV093Item2:
    '入口页地址候选：批量导入服务时，点输入框左侧图标打开候选下拉，点选回填、逐条增删；候选全局保存，重启保持。',
  changelogV093Item3:
    '同步并行拉取：在 设置 › 通用 › 同步 开启，同步向导可同时拉取多个服务；并行拉取数可设为 1–8，默认 4。',
  changelogV093Item4:
    '应用内更新进度：检查到新版本即自动下载，以环形进度显示百分比、已下载大小、速度与剩余时间；连接与下载期间可取消，失败可重试，下载完成后确认安装或稍后再装。',
  changelogV093Item5:
    '更新源默认云服务：首次安装默认使用云服务更新源并自动检查更新，可在 设置 › 开发者 › 更新源 更改；启动时的更新提示带「下载」动作，点击直接开始下载。',
  changelogV093Item6:
    '设置分组调整：外观与语言并入「通用」，设置导航收为通用、快捷键、HTTP、备份、开发者、关于六组。',
  changelogV093Item7:
    '同步移除接口：接口被同步移除时，对应已打开的标签页自动关闭；接口数据与请求历史保留。',
  changelogV093Item8:
    '同步文件上传接口：multipart 接口同步后自动铺好 form-data 与字段行，打开即落在 Body 页签，可直接选择文件发送。',
  changelogV093Item9:
    '批量导入与同步拉取：直接填写 OpenAPI / Swagger 文档地址也能正确识别（原先会被误判为站点首页）；文档地址返回网页时给出明确提示，不再显示底层解析错误。',
  changelogV093Item10: '批量新增变量弹窗：粘贴长文本不再撑出对话框，超出后内部滚动。',
  // v0.9.4 条目与本版 release 说明同源；键序＝徽章分组排列
  changelogV094Date: '2026-11',
  changelogV094Intro:
    '0.9.3 发布后补齐 CLI 工作流与工作空间命令，同步、更新下载与界面文案全面打磨。',
  changelogV094Item1:
    'CLI 工作流保存命令：workflow save 从 JSON 写回整图，文件路径、裸 JSON 与 data 对象三种形态均可；敏感行掩码保护，--show-secrets 放行。',
  changelogV094Item2:
    'CLI 工作空间列表命令：project list 输出工作空间概要与清单，当前空间带 * 标记；支持 --json 结构化输出。',
  changelogV094Item3:
    '同步排队可跳过：同步向导里排队中的服务可「跳过」，跳过行显示中性「已跳过」；重开向导会等上一次拉取退出再发起，不再抢跑。',
  changelogV094Item4: '下载停滞提示：应用内更新下载停滞时隐藏剩余时间与速度，恢复推进后继续显示。',
  changelogV094Item5:
    '动效降级：系统开启「减少动态效果」时，入场动效全局降级——位移与缩放归零，保留淡入淡出。',
  changelogV094Item6: '界面文案精简：全局界面文案更短、更准确，不再被截断。',
  changelogV094Item7:
    'urlencoded 同步信封：urlencoded 接口的请求体同步后按 urlencoded 形态生成，不再误铺 form-data；此前同步的接口不受影响。',
  changelogV094Item8: '键值表格窄列滚动：键值编辑器在窄列下可横向滚动，值与说明列保底可读。',
  // v0.9.5 条目与本版 release 说明同源
  changelogV095Date: '2026-12',
  changelogV095Intro:
    '0.9.4 发布后聚焦同步：接口文档与请求体改按文档顺序呈现，同步后已打开的标签页即时更新。',
  changelogV095Item1:
    '接口文档字段顺序：同步后的接口文档与 JSON 请求体按文档声明的顺序排列，不再按字母排序。',
  changelogV095Item2:
    '存量接口自动更新：升级后已同步的接口自动按文档顺序更新，已填的值不变；新同步的接口在接口树里也按文档顺序排列。',
  changelogV095Item3:
    '已开标签页同步更新：同步应用后，已打开的接口标签页即时反映文档变化，请求体字段随文档增减，已填的值保留。',
  changelogV095Item4:
    '同步向导取消行：运行段取消的服务在对比段同样显示「已取消」，不再显示为红色「已跳过」。',
} as const
