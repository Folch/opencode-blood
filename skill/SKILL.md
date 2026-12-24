---
name: blood-dev
description: Write, test and review code for the Blood programming language (anomalyco/blood). Use when a task touches .blood files, Blood packages or stores, Blood diagnostics, or the Blood ownership spec.
---

# Blood development

Blood is a pre-alpha systems language: no backward compatibility before
1.0, ownership checker with known gaps, crypto and TLS unaudited. State
which Blood version you tested when reporting results.

## Inner loop

Edit, then run `blood test`. It checks the selected tests and what they
reach; it may skip untested code such as `main()`. Do not run
`blood check` after every edit; it is the finish gate, not the loop.

Finish gate, once at the end: `blood check` and `blood lint` (plus
`blood build` for binaries).

## Store

Verdicts live in a store (`.blood/` in the project, or `--db DIR` /
`$BLOOD_DB`). Two packages cannot share one store path; give each
workspace its own. `--frozen` turns auto-sync off: verdicts no longer
pick up disk edits, and the command refuses if a file has changed
since the last load.

## Ownership, in brief

Bare parameters borrow; `mut` is an exclusive borrow; `move` takes
ownership. Views are read-only borrows; a view's source stays locked
while the view lives. Sixteen rules govern accept/refuse; the spec and
its examples live in the blood repo under
`docs/features/ownership-spec/`. When in doubt about a refusal, read
the rule number in the diagnostic before changing code.

Known checker gaps exist (see the blood-spec-conformance repo); a
program the checker accepts is not proof of soundness.

## Effects and tests

Functions declare services with `needs { ... }`; tests swap them with
`provide { std.sys.MemFs } { ... }`. Property tests shrink failures to
small inputs; model checking lives in `pkg/verify`.

## Diagnostics

`blood check` and `blood test` print the rule or diagnostic code with
the place and the borrow site. Quote the code in reports; do not
paraphrase refusals.

## Pitfalls

- No `/* */` comments; one statement per line.
- Closures cannot live in locals or fields yet.
- `for x in mut xs` forbids aliasing `xs` in the body.
- Omit trailing `;`; omit inferred types.
