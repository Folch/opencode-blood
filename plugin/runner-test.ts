// Standalone test for runner.ts (no OpenCode needed):
//   node runner-test.ts /path/to/blood/project
// Runs `blood test` in the given directory and prints the summary.
import { resolveBloodBin, runBlood, summarizeBloodTest } from "./runner.ts"

const dir = process.argv[2] ?? ""
if (dir === "") {
  console.error("usage: node runner-test.ts <project-dir>")
  process.exit(2)
}

const bin = resolveBloodBin()
console.log("bin:", bin)
const res = await runBlood(bin, ["test"], dir, 120_000)
console.log("code:", res.code, "timedOut:", res.timedOut)
console.log("summary:")
console.log(summarizeBloodTest(res.out))

// Summary formatting on a synthetic failure output.
const fake = [
  "some noise",
  "fail cases=1: blood failure: assert failed in blood:x (file_tests.blood:10)",
  "refused blood.drive.some test: [lower] rejected emit",
  "ok listed=0 picked=2 executed=1 passed=0 failed=1 skipped=0 refused=1",
].join("\n")
console.log("synthetic summary:")
console.log(summarizeBloodTest(fake))