# apilot 错误处理

失败都走错误包络：用 `error.code` 精确诊断，用 exit code 决定怎么反应。这里列常见错误码；没列到的按它所属的 exit 族处理。

## Exit 1 — 一般失败

常见错误码：`INTERNAL`、`DB_BUSY`、`DB_QUERY_FAILED`、`WORKFLOW_ASSERT_FAILED`、`WORKFLOW_EXTRACT_EVAL_FAILED`、`WORKFLOW_CONDITION_EVAL_FAILED`、`WORKFLOW_GRAPH_INVALID`。

- `DB_BUSY`：数据库被锁。稍等后重试一次。
- `INTERNAL`，或 `DB_BUSY` 以外的数据库错误码：转述消息后停止，重试同一命令多半没用。
- 工作流求值或断言错误码：工作流跑了，但某个节点的断言、提取或条件失败。读 `error.details` 里的节点明细，转述失败的节点、规则，以及期望值对实际值。
- `WORKFLOW_GRAPH_INVALID`：存储的图无法执行。跑 `workflow validate` 并转述问题清单。

## Exit 2 — 用法错误

常见错误码：`INVALID_ARGUMENT`、`NOT_IMPLEMENTED`。

- 用 `apilot <group> <command> --help` 核对参数名与取值。
- stdout 为空的用法错误来自命令行解析器，stderr 上的消息点名了出错的参数。
- `--workspace` 给的名称或 id 对不上：用 `apilot --json project list` 查到准确名称再试。
- `workflow save` 拒绝了敏感行仍是 `***` 的文件：带 `--show-secrets` 重新取图，改那一份再保存。
- 本 skill 里的命令或旗标被拒：安装的 Apilot 可能比 skill 旧。告诉用户，改按帮助输出操作。

## Exit 3 — 不存在或有歧义

常见错误码：`ENDPOINT_NOT_FOUND`、`ENDPOINT_AMBIGUOUS`、`SERVICE_NOT_FOUND`、`WORKFLOW_NOT_FOUND`、`RUN_NOT_FOUND`。

- `ENDPOINT_NOT_FOUND`：用 `api search <keyword>` 重新找，原样使用返回的 `id`。
- `ENDPOINT_AMBIGUOUS`：稳定键在多个服务里都有。按 `error.details.candidates` 里的 `service` 加 `--service <name>`；服务名本身也重复时这样仍消不了歧，请用户先在应用里给服务改名。
- `SERVICE_NOT_FOUND`：`--service` 给的名称不完全匹配。查到准确的服务名再试。
- `WORKFLOW_NOT_FOUND`：id 在所选工作空间里不存在。重跑 `workflow list`，用它的 `id`。
- `RUN_NOT_FOUND`：没有与该 id 对应的终态执行记录。只有已完成、失败或取消的运行有记录。

## Exit 4 — 执行失败

常见错误码：`TIMEOUT`、`HTTP_REQUEST_FAILED`、`HTTP_SYNTHESIS_INVALID`、`WORKFLOW_NOT_EXECUTABLE`。

- `TIMEOUT` 或 `HTTP_REQUEST_FAILED`：核对工作空间地址、网络可达性，以及应用里配置的超时。
- `HTTP_SYNTHESIS_INVALID`：用接口定义加覆写拼不出请求。用 `api get` 看接口，核对覆写写法。
- `WORKFLOW_NOT_EXECUTABLE`：校验拦下了运行。读 `error.details` 里的 `issues`，改好工作流（改 JSON 后用 `workflow save` 写回，或在应用里改）再校验。

## Exit 5 — 权限拒绝

`PERMISSION_DENIED`：CLI 策略拒绝了命令。读命令、执行命令与工作流组的写命令（`workflow save`）默认放行，其余写命令与危险命令一律拒绝。转述给用户；没有旗标可以越过策略。

## Exit 130 — 取消

`CANCELLED`：用户按 Ctrl+C 中断了运行。转述给用户：工作流可能已写回一部分变量，且不留执行记录。
