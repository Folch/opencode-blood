// opencode-blood plugin: skill + blood tools + /blood-test command +
// filesystem watcher that re-runs `blood test` after .blood edits.
//
// Verified against the OpenCode V2 plugin API (docs/build/plugins/server,
// docs/build/api and openapi.json, checked against the installed v2.2.0
// bundle):
// - Plugin.define, ctx.skill.transform, ctx.command.transform,
//   ctx.tool.transform, ctx.event.subscribe, ctx.session.synthetic,
//   ctx.session.list, ctx.permission.assert, ctx.location.directory
// - the file-change event is "filesystem.changed" with the payload
//   { data: { file, event: "add" | "change" | "unlink" }, location }
// - V2 has no ctx.$ shell helper; the server part runs in the Node
//   server process, so node:child_process is used inside the tool
//   executors (runner.ts), the same runtime class as the docs'
//   fetch/Buffer/setInterval examples.
//
// Options (object form in opencode.jsonc "plugins"):
// - bloodBin: path to the blood binary (default: resolveBloodBin)
// - autoTest: false disables the filesystem watcher (default true, and
//   only active in directories that hold a package.blood)
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { Plugin, Skill } from "@opencode/plugin"
import { resolveBloodBin, runBlood, summarizeBloodTest } from "./runner"

const DEBOUNCE_MS = 1500
const RUN_TIMEOUT_MS = 300_000

interface PluginOptions {
  bloodBin?: string
  autoTest?: boolean
}

// The skill ships next to the plugin in the repo (skill/ beside plugin/);
// flat installs put it beside index.ts. Check both.
function skillFilePath(): string {
  let here = ""
  try {
    here = dirname(fileURLToPath(import.meta.url))
  } catch {
    return ""
  }
  const candidates = [join(here, "skill", "SKILL.md"), join(here, "..", "skill", "SKILL.md")]
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  return ""
}

export default Plugin.define({
  id: "opencode-blood",
  async setup(ctx) {
    const options = (ctx.options ?? {}) as PluginOptions
    const bin = resolveBloodBin(options.bloodBin)
    const dir = ctx.location.directory

    // The blood-dev skill: inner loop, store semantics, ownership rules.
    const skillPath = skillFilePath()
    let skillContent = ""
    if (skillPath !== "" && existsSync(skillPath)) {
      skillContent = readFileSync(skillPath, "utf8")
    }
    await ctx.skill.transform((editor) => {
      editor.add({
        id: Skill.ID.make("blood-dev"),
        name: Skill.Name.make("Blood development"),
        description:
          "Write, test and review code for the Blood programming language (anomalyco/blood). Use when a task touches .blood files, Blood packages or stores, Blood diagnostics, or the Blood ownership spec.",
        path: skillPath === "" ? undefined : Skill.Info.fields.path.make(skillPath),
        content: skillContent,
      })
    })

    // Tools: the inner loop as first-class operations.
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "blood_test",
        description:
          "Run `blood test` in the Blood project at this location. Returns the verdict line plus any failing or refused test names. Optional `args` are appended to `blood test` (for example `-k name path/to/file_tests.blood`).",
        input: {
          type: "object",
          properties: {
            args: { type: "string", description: "Extra arguments for blood test, space separated" },
          },
          additionalProperties: false,
        },
        execute: async (input, context) => {
          const raw = (input as { args?: string }).args
          const extra = typeof raw === "string" ? raw.split(/\s+/).filter((s) => s !== "") : []
          const res = await runBlood(bin, ["test", ...extra], dir, RUN_TIMEOUT_MS, context.signal)
          const head = summarizeBloodTest(res.out)
          return { content: res.timedOut ? head + "\n(timed out after " + RUN_TIMEOUT_MS + " ms)" : head }
        },
      })
      editor.add({
        name: "blood_check",
        description:
          "Run the `blood check` finish gate in the Blood project at this location. Use once at the end, not after every edit.",
        input: { type: "object", properties: {}, additionalProperties: false },
        execute: async (_input, context) => {
          const res = await runBlood(bin, ["check"], dir, RUN_TIMEOUT_MS, context.signal)
          const head = summarizeBloodTest(res.out)
          return { content: res.timedOut ? head + "\n(timed out)" : head }
        },
      })
      editor.add({
        name: "blood_run",
        description:
          "Run a Blood program with `blood run <entry>`. Blood is pre-alpha and this executes compiled code, so it asks for permission first (action `blood-run`).",
        input: {
          type: "object",
          properties: { entry: { type: "string", description: "Entry point, for example hello.main" } },
          required: ["entry"],
          additionalProperties: false,
        },
        execute: async (input, context) => {
          const entry = (input as { entry: string }).entry
          await ctx.permission.assert({
            sessionID: context.sessionID,
            agent: context.agent,
            source: { type: "tool", messageID: context.messageID, id: context.id },
            action: "blood-run",
            resources: [entry],
            save: [entry],
          })
          const res = await runBlood(bin, ["run", entry], dir, RUN_TIMEOUT_MS, context.signal)
          return { content: res.out.slice(-4000) }
        },
      })
    })

    // /blood-test: run the test now and post the verdict, no model needed.
    await ctx.command.transform((editor) => {
      editor.add({
        name: "blood-test",
        description: "Run blood test now and post the verdict into the session",
        execute: async ({ sessionID }) => {
          const res = await runBlood(bin, ["test"], dir, RUN_TIMEOUT_MS)
          await ctx.session.synthetic({
            sessionID,
            text: "blood test: " + summarizeBloodTest(res.out),
          })
        },
      })
    })

    // Watcher: after a .blood file changes, re-run blood test once the
    // edits settle and post the verdict into the sessions of that
    // location. Best effort: failures are logged, never thrown.
    if (options.autoTest !== false && existsSync(join(dir, "package.blood"))) {
      const controller = new AbortController()
      const timers = new Map<string, ReturnType<typeof setTimeout>>()
      void (async () => {
        for await (const event of ctx.event.subscribe({
          types: ["filesystem.changed"],
          signal: controller.signal,
        })) {
          try {
            const file = event.data?.file
            const kind = event.data?.event
            if (typeof file !== "string" || file === "") continue
            if (kind === "unlink") continue
            if (!file.endsWith(".blood")) continue
            if (file.includes("/.blood/")) continue
            const key = event.location?.directory ?? dir
            const prev = timers.get(key)
            if (prev !== undefined) clearTimeout(prev)
            timers.set(
              key,
              setTimeout(() => {
                timers.delete(key)
                void (async () => {
                  try {
                    const res = await runBlood(bin, ["test"], key, RUN_TIMEOUT_MS, controller.signal)
                    const text =
                      "blood test (auto, after editing " + file.split("/").pop() + "): " +
                      summarizeBloodTest(res.out)
                    const page = await ctx.session.list({ directory: key, limit: 5 })
                    for (const session of page.data) {
                      await ctx.session.synthetic({ sessionID: session.id, text })
                    }
                  } catch (err) {
                    console.error("opencode-blood watcher:", String(err))
                  }
                })()
              }, DEBOUNCE_MS),
            )
          } catch (err) {
            // A malformed event must never kill the watcher loop.
            console.error("opencode-blood watcher event:", String(err))
          }
        }
      })()
      return () => {
        controller.abort()
        for (const timer of timers.values()) clearTimeout(timer)
      }
    }
  },
})