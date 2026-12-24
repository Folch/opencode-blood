# opencode-blood

OpenCode integration for the Blood programming language: a skill that
teaches the inner loop and the ownership rules, plus a plugin that
brings the Blood workflow into the session as tools, a command and an
auto-test watcher.

## What works today

`skill/SKILL.md` is a complete OpenCode skill for Blood development:
inner loop (`blood test`, finish gate `blood check` + `blood lint`),
store semantics, ownership in brief, effects and tests, diagnostic
reading, pitfalls. Install by copying it into `.opencode/skills/` of a
project or into the global skills directory. It works without any
plugin.

The plugin (`plugin/index.ts`) loads as an OpenCode local plugin from
`.opencode/plugins/opencode-blood/` and adds:

- the skill above, registered through `ctx.skill.transform`
- `blood_test` / `blood_check` / `blood_run` tools (`blood_run` asks
  for permission first: Blood is pre-alpha and it executes compiled
  code)
- a `/blood-test` command that runs the test and posts the verdict
  into the session without a model step
- a watcher: after a `.blood` file changes through OpenCode, `blood
  test` re-runs once edits settle (1.5 s debounce) and the verdict is
  posted into the sessions of that location (option `autoTest: false`
  disables it; only active where a `package.blood` exists)

Verified end to end on OpenCode v2.2.0 with a headless `opencode run`
session against the local model: the tools register, `blood_test`
returns the real verdict line, and the runner is unit tested
standalone (`plugin/runner-test.ts`). The watcher's edit trigger is
not end-to-end verified yet (see DESIGN.md); disable it with
`autoTest: false` if you do not want it.

## Install

Copy `plugin/` and `skill/` into `.opencode/plugins/opencode-blood/`
of a project (keeping `skill/` beside the plugin files), or point
`plugins` in `opencode.jsonc` at the directory. Options:

```jsonc
{
  "plugins": [
    {
      "package": "./.opencode/plugins/opencode-blood",
      "options": { "autoTest": true, "bloodBin": "" }
    }
  ]
}
```

`bloodBin` defaults to `$BLOOD_BIN`, then `~/.blood/bin/blood`, then
`blood` on PATH.

## Layout

```
skill/SKILL.md         the skill (works standalone, no plugin needed)
plugin/index.ts        plugin: skill + tools + command + watcher
plugin/runner.ts       blood process runner (no OpenCode imports)
plugin/runner-test.ts  standalone runner test (node runner-test.ts DIR)
DESIGN.md              phases, verified API surface, options, testing
```

No .gitignore, no local artifacts: everything here is repo content.
## License

MIT OR Apache-2.0, © 2026 Albert Folch (see LICENSE-MIT and
LICENSE-APACHE).
