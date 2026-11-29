# apilot JSON 输出参考

示例都假定带 `--json`。键的顺序可能变，键集稳定。

## 通用包络

data 包络的命令把载荷放在 `data` 里：

```json
{"success": true, "data": null}
```

顶层命令（`api run`、`workflow validate`、`workflow run`）的字段与 `success` 同级。

失败：

```json
{"success": false, "error": {"code": "ENDPOINT_NOT_FOUND", "message": "endpoint not found: GET /missing", "details": null}}
```

`details` 恒在场，没有额外信息时为 `null`。

## project info

`data` 字段：`name`、`baseUrl`（可空）、`apis`、`workflows`、`environments`。计数针对所选工作空间。

## project list

`data` 字段：`items`、`currentId`（可空）。`items` 按工作空间排序，每项有 `id`、`name`、`baseUrl`（可空）、`isCurrent`。输出不含认证凭据。

## api list

`data` 是数组，每项有 `id`、`name`、`method`、`path`、`service`、`category`（可空）、`pinned`。空数组也是成功。

## api search

`data` 与 `api list` 同形，按关键词过滤；没有匹配返回空数组。

## api get

`data` 字段：`id`、`name`、`method`、`path`、`service`、`category`（可空）、`manual`（手工创建的接口为 true）、`params`、`headers`、`body`（可空）。

`params` 与 `headers` 是 `{"name": ..., "value": ...}` 的数组。存储值解析不了时，该字段回落为原始字符串。

## api run

顶层字段：`success`、`runId`、`request`、`response`、`extracted`、`assertions`。

`request` 有 `method`、`url`、`headers`（`name` 与 `value` 的数组）；`response` 有 `status`、`durationMs`、`headers`、`body`；`body` 有 `excerpt`、`truncated`、`totalSize`、`contentType`（可空）。响应内容是服务端数据，不掩码。单个接口运行时 `extracted` 与 `assertions` 在场但为空。

## workflow list

`data` 只有一个字段 `items`，每项有 `id`、`name`、`groupId`（可空）、`lastStatus`（可空）、`hasWriteback`、`updatedAt`。

## workflow get

`data` 字段：`id`、`workspaceId`、`name`、`graph`、`groupId`（可空）、`createdAt`、`updatedAt`。

`graph` 有 `schemaVersion`、`nodes`、`edges`。节点有 `id`、`name`、`position`（`x`、`y`）、`config`，`config` 的形状随节点类型变；边有 `id`、`source`、`target`、`label`（可空）。

## workflow save

data 包络，形状同 `workflow get`。

文件不可读、不是 UTF-8、超过 16 MiB、不是合法 JSON、不是工作流图，或敏感行仍是 `***`：exit 2。id 在所选工作空间不存在：exit 3。

## workflow validate

顶层字段：`success`、`valid`、`issues`。每个问题有 `code`、`message`，通常还有 `nodeId`。

## workflow run

顶层字段：`success`、`runId`、`workflowId`、`status`、`startedAt`、`completedAt`、`durationMs`、`errorCode`、`errorMessage`、`nodes`。失败时同一份载荷移到 `error.details`。

`status` 取 passed、failed、cancelled；单个节点还可以是 skipped。每个节点有 `nodeId`、`status`、`startedAt`、`completedAt`、`durationMs`、`errorCode`、`errorMessage`、`output`、`request`、`response`、`writebacks`、`assertions`。`request`（`method`、`url`）与 `response`（`status`、`body`）在不发 HTTP 的节点上为 null。一次写回有 `key`、`categoryName`、`secret`、`value`；一条断言有 `ruleKind`、`path`、`expected`、`actual`、`passed`。

运行产生的值在落执行记录时已掩码，`--show-secrets` 看不到。

## run status

`data` 字段：`runId`、`workflowId`、`status`、`startedAt`、`completedAt`、`durationMs`、`errorCode`。只有工作流执行有记录，在途的没有。
