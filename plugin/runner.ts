// Blood command runner shared by the plugin's tools, command and watcher.
//
// Plain TypeScript with no OpenCode imports so it can be unit tested
// outside the server with `node runner-test.ts` (Node strips types
// natively since v23). The OpenCode V2 plugin API has no shell helper
// (no ctx.$); the server part runs in the Node server process, so
// node:child_process is the execution path, the same runtime class as
// the fetch/Buffer/setInterval examples in the plugin docs.
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"

export interface BloodRun {
  code: number
  out: string
  timedOut: boolean
}

// Cap on captured output: a runaway blood test must not exhaust the
// server process memory inside the timeout window.
const MAX_OUT = 8 * 1024 * 1024

// Resolve the blood binary: explicit option, then $BLOOD_BIN, then the
// standard install at ~/.blood/bin/blood (the server process PATH may
// not include it), then bare "blood" on PATH.
export function resolveBloodBin(explicit?: string): string {
  if (explicit && explicit !== "") return explicit
  const fromEnv = process.env.BLOOD_BIN
  if (fromEnv && fromEnv !== "") return fromEnv
  const home = process.env.HOME ?? ""
  const local = home + "/.blood/bin/blood"
  if (home !== "" && existsSync(local)) return local
  return "blood"
}

export function runBlood(
  bin: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<BloodRun> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ code: -1, out: "(aborted before start)", timedOut: false })
      return
    }
    const child = spawn(bin, args, { cwd, shell: false })
    let out = ""
    let truncated = false
    let timedOut = false
    const kill = () => child.kill("SIGKILL")
    const timer = setTimeout(() => {
      timedOut = true
      kill()
    }, timeoutMs)
    const onAbort = () => kill()
    signal?.addEventListener("abort", onAbort)
    // Cap the buffer: a runaway blood test must not exhaust server memory.
    const capture = (d: Buffer) => {
      if (truncated) return
      if (out.length + d.length > MAX_OUT) {
        out += d.toString().slice(0, MAX_OUT - out.length)
        out += "\n[opencode-blood: output truncated at " + MAX_OUT + " bytes]\n"
        truncated = true
      } else {
        out += d.toString()
      }
    }
    child.stdout.on("data", capture)
    child.stderr.on("data", capture)
    child.on("error", (err: Error) => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", onAbort)
      resolve({ code: -1, out: out + "\n" + err.message, timedOut })
    })
    child.on("close", (code: number | null) => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", onAbort)
      resolve({ code: code ?? -1, out, timedOut })
    })
  })
}

// The verdict line `blood test` prints, e.g.
//   ok listed=0 picked=3 executed=3 passed=3 failed=0 skipped=0 refused=0
// plus the first failing and refused test names when there are any.
export function summarizeBloodTest(text: string): string {
  const lines = text.split("\n")
  const verdicts = lines.filter((l) => /listed=.*passed=/.test(l))
  const failures = lines.filter((l) => l.startsWith("fail cases="))
  const refusals = lines.filter((l) => l.startsWith("refused "))
  const parts: string[] = []
  const verdict = verdicts[verdicts.length - 1]
  if (verdict) parts.push("verdict: " + verdict.trim())
  for (const f of failures.slice(0, 3)) parts.push(f.trim())
  for (const r of refusals.slice(0, 3)) parts.push(r.trim())
  if (parts.length === 0) {
    const tail = lines.slice(-6).join("\n").trim()
    parts.push(tail === "" ? "(no output)" : tail)
  }
  return parts.join("\n")
}