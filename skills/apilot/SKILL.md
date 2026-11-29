---
name: apilot
description: 用 apilot CLI 操作本机 Apilot 工作空间：查接口、调接口，查看、校验、运行工作流，把改好的工作流 JSON 写回。用户提到 Apilot，或要调用、排查、查找某个接口，运行或校验工作流，修改工作流时使用——哪怕只说了接口名（“调一下登录接口”“checkout 工作流为什么失败”）。
compatibility: 需本机已安装 Apilot，并在「设置 › 开发者 › 高级」开启 CLI（apilot 在 PATH 上）。
---

# Apilot CLI

## 能做什么

- 接口：列出、搜索、查看、带覆写调用。
- 工作流：列出、取图、写回、校验、运行。
- 接口、变量、Swagger 同步只能在应用里改；CLI 唯一的写命令是 `workflow save`。
- CLI 与应用共用数据目录：应用里的改动 CLI 立即可见，CLI 跑过的请求与工作流出现在应用的请求历史里。

## 开工前

1. `apilot --version` 报命令不存在：请用户在「设置 › 开发者 › 高级」开启 CLI，再开一个新终端。
2. `apilot --json project list` 看有哪些工作空间；`apilot --json project info` 确认当前空间的 `name`、`baseUrl` 是用户说的那一端。拿不准就问。
3. 用户点名了别的空间：本次会话每条命令都带 `--workspace <名称|id>`。缺省作用于应用当前所在的空间，它随时可能被用户切走。

## 通用规则

- 一律带 `--json`：stdout 恰好一个 JSON 文档，stderr 为空。exit 2 且 stdout 为空，说明参数被拒，原因在 stderr。
- 只读命令随时可跑：`project info`、`project list`、`api list`、`api search`、`api get`、`workflow list`、`workflow get`、`workflow validate`。
- 会发请求的先确认：`api run` 的 GET、HEAD、OPTIONS 直接跑；其他方法与 `workflow run`，用户本轮没明说要跑，就先确认目标地址与副作用。
- 敏感值默认显示为 `***`。用户明确要看某个值才加 `--show-secrets`，看到的值只留在对话里。
- 旗标与取值问 `apilot <group> <command> --help`。

## 调接口

1. 找到它：`apilot --json api search <关键词>` 按标题、路径、分类名、方法模糊匹配，再用 `apilot --json api get <id>` 看定义。接口 id 是稳定键（"METHOD /path"，含空格要加引号）或 UUID。
2. 发送：`apilot --json api run <id>`。覆写只作用于本次、不写回——`--param`、`--query`、`--header` 按名替换且可重复；`--body` 或 `--body-file` 整体替换请求体；`--form`、`--form-file` 用于表单体。
3. PowerShell 传内联 JSON：外层双引号、内层单引号，如 `--body "{'key':'value'}"`。同一份 JSON 要反复改着重发，才写入文件走 `--body-file <path>`。
4. 读结果：exit 0 只说明有响应。看 `response.status` 与 `body`；`truncated` 为 true 时 `body` 只是预览。

```powershell
apilot --json api search login
apilot --json api get "POST /login" --service "Auth"
apilot --json api run "POST /login" --query verbose=1 --body "{'user':'demo'}"
```

## 工作流

- 运行：`apilot --json workflow run <id>` 阻塞到终态。读到 `status`（passed、failed、cancelled）并把失败节点转述给用户，才算跑完；输出丢了用 `apilot --json run status <runId>` 回查。
- 校验：`apilot --json workflow validate <id>` 合法与否都 exit 0，读 `valid` 与 `issues`。
- 运行会边跑边把提取值写回变量分类；中途被杀可能已写回一部分，且不留执行记录。

改工作流：

1. 取图：`apilot --show-secrets --json workflow get <id>`。
2. 改 JSON。
3. 写回前确认两件事：用户同意保存；应用里没开着这个工作流。应用察觉不到外部改动，之后在应用里保存会覆盖 CLI 的写入。
4. 写回：`apilot --json workflow save <id> --file <path>`。文件可以是整图对象、`workflow get` 的完整输出或其 `data` 对象。
5. 校验：`apilot --json workflow validate <id>`。

敏感行还是 `***` 的图会被拒（exit 2）：回到第 1 步，带 `--show-secrets` 重取。

## 读结果

成功是 `{"success":true,"data":…}`，或 `success` 与业务字段同级的顶层结果（`api run`、`workflow validate`、`workflow run`）；失败是 `{"success":false,"error":{"code","message","details"}}`。不认识的字段忽略。

| Exit | 含义 |
| ---- | ---- |
| `0` | 成功，含空结果。 |
| `1` | 内部、存储或工作流求值出错。 |
| `2` | 用法错误：参数不对或命令不存在。 |
| `3` | 资源不存在或有歧义。 |
| `4` | 执行失败：传输、超时，或工作流运行前被拒。 |
| `5` | 权限拒绝。 |
| `130` | 用户取消（Ctrl+C）。 |

要某个命令的字段细节，读 `references/output.md`；要定位一次失败并决定下一步，读 `references/errors.md`。
