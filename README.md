# opencode-blood

OpenCode integration for the Blood programming language: a skill that
teaches the inner loop and the ownership rules, and a plugin skeleton
for the automation that comes later.

## What works today

`skill/SKILL.md` is a complete OpenCode skill for Blood development:
inner loop (`blood test`, finish gate `blood check` + `blood lint`),
store semantics, ownership in brief, effects and tests, diagnostic
reading, pitfalls. Install by copying it into `.opencode/skills/` of a
project or into the global skills directory.

## What is skeleton

`plugin/index.ts` loads as an OpenCode local plugin (`.opencode/
plugins/opencode-blood/`). It registers the skill and a `/blood-test`
command stub. Two parts are commented out because the v2 plugin API for
shell execution and for the file-edit event name is not yet confirmed;
see DESIGN.md.

## Layout

```
skill/SKILL.md     the skill (works standalone, no plugin needed)
plugin/index.ts    plugin skeleton (skill + command stub, TODOs marked)
DESIGN.md          plugin phases, verified API surface, open questions
```

No .gitignore, no local artifacts: everything here is repo content.
