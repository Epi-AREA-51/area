# @area/plugin-sdk

The interface between the AREA server and the plugins in `plugins/`. A plugin gives one service
its node types: triggers, conditions and actions that workflows use. It depends only on this
package, so it cannot import the server. The SDK has no runtime dependency.

## What it exports

| Export | Role |
| --- | --- |
| `definePlugin({ service, nodeTypes })` | Builds a plugin and stamps it with `SDK_VERSION` |
| `NodeTypeDefinition` | One node type: `key`, `kind`, `params`, `secretParams`, `publishes`, `description { fr, en }`, `execute(ctx, params)` |
| `ExecutionContext` | What `execute` receives: `http` (the server's `fetch`), `logger` and the run's `event` |
| `NodeResult` | What `execute` returns: `outputs`, and `branch` (`"true"` or `"false"`) for a condition |
| `checkPlugin()`, `checkPlugins()` | The checks the server runs at startup; each problem is one sentence |
| `SDK_VERSION` | The server refuses a plugin built for another major version |

## Rules

- `key` is `service.action` in lower case and starts with the plugin's `service`. It is frozen once
  published: saved workflows refer to it.
- `params` lists every parameter the node reads. A workflow is saved only if each node gives exactly
  these parameters (`MISSING_PARAM`, `UNKNOWN_PARAM`).
- `secretParams`, each one also in `params`, are shown as `***` in every answer of the server.
- `publishes` lists every key of `outputs`; later nodes reference them as `{{ node.key }}`.
- `execute` gets the parameters after substitution. To fail, throw an `Error` whose message can be
  shown to the user and never contains a secret. Calls to other services go through `ctx.http`,
  with a timeout.

The procedure to add a plugin is in [HOWTOCONTRIBUTE.md](../../HOWTOCONTRIBUTE.md#add-a-plugin).
