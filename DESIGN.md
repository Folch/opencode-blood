# Design — opencode-blood plugin

## Goal

Make an OpenCode session productive in a Blood repo: the agent knows
the inner loop, runs the right commands at the right moment, and sees
verdicts without being told.

## Phases

0. **Skill (done).** `skill/SKILL.md` carries the knowledge: inner loop
   vs finish gate, store semantics, ownership rules, effects,
   diagnostics, pitfalls. Works without any plugin.
1. **Plugin with skill + command (skeleton in `plugin/index.ts`).**
   Registers the skill via `ctx.skill.transform` and a `/blood-test`
   command via `ctx.command.transform`. The command is a stub because
   shell execution from a v2 plugin is unconfirmed.
2. **Auto-test after edits.** Subscribe to the file-edit event, run
   `blood test` in the project directory when a `.blood` file changes,
   report through `ctx.session.synthetic`. Blocked on confirming the
   event type name and shell execution.
3. **Permissions and safety.** Blood is pre-alpha; `blood run` executes
   compiled code. Any plugin that triggers runs should go through
   `ctx.permission.assert` with an explicit action, not silently.

## Verified API surface (docs read 23 Dec 2026)

- `Plugin.define({ id, setup(ctx) })` from `@opencode/plugin`
- `ctx.skill.transform(editor.add/update/remove)`, `Skill.ID.make`
- `ctx.command.transform(editor.add({ name, description, execute }))`
- `ctx.event.subscribe({ types, signal })`
- `ctx.session.prompt / synthetic / interrupt`
- `ctx.permission.assert`
- Local plugin directory loads `index.ts` as the server part

## Open questions

- Shell execution from a v2 plugin: is there a `ctx.$` or equivalent?
  The v1 API had it; v2 docs read so far do not show it.
- Exact event type name and payload for file edits (`file.edited`?).
- Whether a plugin may run long commands without blocking the session.

## Non-goals

- Not a Blood formatter or LSP; those exist elsewhere (Bloodier,
  blood-language-server).
- Not publishing to npm until phase 2 works on a running server.
