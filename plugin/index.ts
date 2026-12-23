// opencode-blood plugin skeleton (v0, experimental).
//
// VERIFIED against the OpenCode v2 plugin API (docs/build/plugins):
// Plugin.define, ctx.skill.transform, ctx.command.transform,
// ctx.event.subscribe, ctx.session.synthetic.
//
// NOT VERIFIED and marked TODO below: shell execution from a plugin
// and the exact event type name for file edits. Until those are
// confirmed against the running server, the plugin loads and registers
// the skill and the command stub, but does not auto-run blood.
import { Plugin, Skill } from "@opencode/plugin"

export default Plugin.define({
  id: "opencode-blood",
  async setup(ctx) {
    // Register the blood-dev skill so sessions in this location know
    // the inner loop and the ownership rules. Path points at the skill
    // shipped in this repo.
    await ctx.skill.transform((editor) => {
      editor.add({
        id: Skill.ID.make("blood-dev"),
        name: Skill.Name.make("Blood development"),
        description:
          "Write, test and review code for the Blood programming language.",
        path: Skill.Info.fields.path.make(__dirname + "/../skill/SKILL.md"),
        content: "",
      })
    })

    // TODO(unverified): shell execution from a v2 plugin is not
    // confirmed in the docs read for this skeleton. The command stub
    // below therefore only posts a reminder; wire it to a real
    // `blood test` run once the shell API is confirmed.
    await ctx.command.transform((editor) => {
      editor.add({
        name: "blood-test",
        description: "Run blood test in the current project (stub)",
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({
            sessionID,
            text:
              (prompt.text ? prompt.text + "\n" : "") +
              "Reminder: run `blood test` in the project directory, then " +
              "`blood check` and `blood lint` as the finish gate.",
            delivery,
          })
        },
      })
    })

    // TODO(unverified): confirm the event type name for file edits
    // before subscribing. When confirmed, run blood test after edits
    // to .blood files and report via ctx.session.synthetic.
    // const controller = new AbortController()
    // void (async () => {
    //   for await (const event of ctx.event.subscribe({
    //     signal: controller.signal,
    //   })) {
    //     // if (event.type === "file.edited" && event.properties.path.endsWith(".blood")) { ... }
    //   }
    // })()
    // return () => controller.abort()
  },
})
