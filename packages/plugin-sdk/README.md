# @area/plugin-sdk

The interface between the AREA server and the plugins in `plugins/`. A plugin gives one service
its node types: triggers, conditions and actions that workflows use. It depends only on this
package, so it cannot import the server. The SDK has no runtime dependency.

## What it exports

| Export | Role |
| --- | --- |
| `definePlugin({ service, nodeTypes })` | Builds a plugin and stamps it with `SDK_VERSION` |
| `NodeTypeDefinition` | One node type: `key`, `kind`, `params`, `secretParams`, `publishes`, `description { fr, en }`, `credential`, `validate(params)`, `poll(ctx, params, since)` for a trigger, `execute(ctx, params)` |
| `PluginContext` | What `poll` receives: `http` (the server's `fetch`), `logger`, and `credential` when the node type asks for it |
| `ExecutionContext` | What `execute` receives: the same, plus the run's `event` |
| `PolledEvent` | What `poll` returns, one per occurrence: `eventId` (the service's own id) and `data` |
| `NodeResult` | What `execute` returns: `outputs`, and `branch` (`"true"` or `"false"`) for a condition |
| `requestJson(node, ctx, url, init, refusal)` | Calls the service through `ctx.http` with a 10 s timeout, and gives its JSON answer or a clear error |
| `requireCredential(node, ctx)`, `requireParam(node, params, name)` | The value, or an error naming the node type |
| `isObject(value)` | To read a JSON answer safely |
| `checkPlugin()`, `checkPlugins()` | The checks the server runs at startup; each problem is one sentence |
| `SDK_VERSION` | The server refuses a plugin built for another major version |

## Rules

- `key` is `service.action` in lower case and starts with the plugin's `service`. It is frozen once
  published: saved workflows refer to it.
- `params` lists every parameter the node reads. A workflow is saved only if each node gives exactly
  these parameters (`MISSING_PARAM`, `UNKNOWN_PARAM`).
- `validate(params)`, optional, returns the names of the parameters whose value is invalid, without
  calling a service. The server runs it on save and answers `INVALID_PARAM` for each. It only gets the
  values already known: one holding a `{{ node.key }}` is left out, so `execute` must still check it. A
  blank value is refused for every parameter (`MISSING_PARAM`), with no code in the plugin.
- `secretParams`, each one also in `params`, are shown as `***` in every answer of the server.
- `publishes` lists every key of `outputs`; later nodes reference them as `{{ node.key }}`.
- `kind: "trigger"` needs `poll(ctx, params, since)`; a condition or an action has none. `poll`
  returns the occurrences that happened after `since` (the date the workflow was enabled), each with
  the service's own `eventId`, such as a pull request id. It may return one already seen: the server
  keeps each `eventId` once per workflow ([ADR-0005](../../docs/adr/0005-event-deduplication.md)).
  Then `execute` of the trigger turns `ctx.event`, the `data` of one occurrence, into `outputs`.
- `credential: true` means the node needs the user's credential for the plugin's `service` (an
  OAuth access token or a webhook URL, kept encrypted by the Auth module). It is given in
  `ctx.credential`, never as a parameter. The service name must be the one the Auth module uses
  (`github`, `gmail`, `google_calendar`, `discord`).
- The workflow runner (`RunWorkflow`) passes the credential to `execute`, and calls `execute` of
  the trigger with each occurrence. `PollTriggers` calls `poll` at a regular interval
  (`TRIGGER_POLL_SECONDS`).
- `execute` gets the parameters after substitution. To fail, throw an `Error` whose message can be
  shown to the user and never contains a secret. Call other services with
  `requestJson`, which sets the timeout and hides the cause of a failure.

The procedure to add a plugin is in [HOWTOCONTRIBUTE.md](../../HOWTOCONTRIBUTE.md#add-a-plugin).
