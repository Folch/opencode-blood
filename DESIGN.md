# Design — opencode-blood plugin

## Goal

Make an OpenCode session productive in a Blood repo: the agent knows
the inner loop, runs the right commands at the right moment, and sees
verdicts without being told.

## Phases

0. **Skill (done).** `skill/SKILL.md` carries the knowledge: inner loop
   vs finish gate, store semantics, ownership rules, effects,
   diagnostics, pitfalls. Works without any plugin.
1. **Plugin with skill, tools and command (done).** `plugin/index.ts`
   registers the skill, three tools (`blood_test`, `blood_check`,
   `blood_run`) and a `/blood-test` command that runs the test and posts
   the verdict without a model step.
2. **Auto-test after edits (done).** A `filesystem.changed` watcher
   re-runs `blood test` once `.blood` edits settle (1.5 s debounce) and
   posts the verdict into the sessions of that location. Active only in
   directories holding a `package.blood`; disable with the `autoTest`
   option.
3. **Permissions and safety (done).** Blood is pre-alpha and `blood
   run` executes compiled code: the `blood_run` tool goes through
   `ctx.permission.assert` (action `blood-run`) before spawning. The
   watcher and the other tools only run check-style commands.

## Verified API surface

Read 23 Dec 2026 from docs/build/plugins/server and docs/build/api
(openapi.json), cross-checked against the installed v2.2.0 bundle:

- `Plugin.define({ id, setup(ctx) })`; `ctx.location.directory`;
  `ctx.options` (object form in `opencode.jsonc`).
- `ctx.skill.transform` with `Skill.ID.make` / `Skill.Name.make` /
  `Skill.Info.fields.path.make`; skill entries carry `path` and
  `content`.
- `ctx.command.transform`; `execute({ sessionID, prompt, delivery })`.
- `ctx.tool.transform`; `editor.add({ name, description, input,
  execute })`; executors receive `context.signal`, `context.sessionID`,
  `context.agent`, `context.messageID`, `context.id`.
- `ctx.permission.assert({ sessionID, agent, source, action,
  resources, save })`; a deny rejects with a `Tool.Error` the model
  sees.
- `ctx.event.subscribe({ types, signal })`. The file-change event is
  **`filesystem.changed`** with `{ data: { file, event: "add" |
  "change" | "unlink" }, location: { directory } }`. (An earlier draft
  guessed `file.edited`; that string exists in the bundle but is not
  the V2 event in the public schema — `filesystem.changed` is.)
- `ctx.session.synthetic({ sessionID, text })`;
  `ctx.session.list({ directory, limit })` returns `{ data: [...],
  cursor }` and `Session.Info` carries `id`.
- Shell execution: V2 has **no** `ctx.$` helper. The server part runs
  in the Node server process, so `node:child_process` is used inside
  tool executors (`plugin/runner.ts`), the same runtime class as the
  docs' `fetch`/`Buffer`/`setInterval` examples. `runner.ts` has no
  OpenCode imports and is unit tested with `node runner-test.ts
  <project-dir>` (Node strips types natively since v23).
- Long commands: executors honour `context.signal` and a 300 s
  timeout; the watcher debounces so a burst of edits costs one test.

## Options

```jsonc
{
  "plugins": [
    { "package": "./.opencode/plugins/opencode-blood", "options": { "autoTest": true, "bloodBin": "" } }
  ]
}
```

- `bloodBin`: path to the blood binary. Default resolution:
  `$BLOOD_BIN`, then `~/.blood/bin/blood` (the server process PATH may
  not include it), then bare `blood`.
- `autoTest`: `false` disables the watcher (default true).

## Testing status

- `runner.ts`: standalone, verified with `node runner-test.ts` against
  a real `blood new` project (verdict extraction and synthetic failure
  formatting).
- Plugin load, tool registration and a `blood_test` call through a
  headless `opencode run` session (OpenCode v2.2.0 + the local model):
  verified 23 Dec 2026; the model listed the three tools and reported
  the real verdict line.
- Watcher: NOT end-to-end verified in this environment, and after
  five attempts covering three distinct edit paths (external shell
  edit, agent write-tool edit, agent shell-command edit) the verdict
  is that `filesystem.changed` does not reach the plugin subscription
  here at all: each time the file changed (mtime confirms) the store
  mtime stayed at the staging time and no synthetic message appeared
  in the session; the server log stayed clean of plugin errors. The
  subscription uses the documented event schema and the synthetic
  posting path the documented API, but the trigger needs an
  environment where the event is emitted (possibly an interactive
  TUI/desktop session) to confirm. Until then treat the watcher as
  best-effort; `autoTest: false` disables it.

  Open question for the next investigation: the only documented
  emitter of `filesystem.changed` in the OpenCode docs is the
  experimental per-file `experimental.fs.watch` (24 h expiry), which
  this plugin does not call; the server also ships a built-in
  `Config.Watcher`. Which environments emit the event broadly is
  unresolved, so the watcher may simply never fire outside a TUI or
  desktop session.

## Non-goals

- Not a Blood formatter or LSP; those exist elsewhere (Bloodier,
  blood-language-server).
- Not publishing to npm until the headless end-to-end run is green on
  a release OpenCode version.