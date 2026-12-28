/** Run one part of the workspace test plan with the pinned Blood CLI. */
import { ROOT, fail, run } from "./lib/run";

const [indexArg, countArg, list, ...extra] = process.argv.slice(2);
const index = Number(indexArg);
const count = Number(countArg);
if (!Number.isSafeInteger(index) || !Number.isSafeInteger(count) || index < 0 || index >= count ||
    (list !== undefined && list !== "--list") || extra.length) {
  fail("usage: bun tools/test_shard.ts INDEX COUNT [--list] (INDEX starts at zero)", 2);
}

const plan = Bun.spawnSync(["blood", "--json", "test", "--list"], { cwd: ROOT, stderr: "inherit" });
if (plan.exitCode !== 0) fail(plan.stdout.toString(), plan.exitCode || 1);
const { choices } = JSON.parse(plan.stdout.toString()) as { choices: { name: string }[] };
const names = choices.map(({ name }) => name).sort();
if (new Set(names).size !== names.length) fail("Blood listed duplicate test names; exact-name sharding would run them more than once");
const selected = names.filter((_, position) => position % count === index);
if (!selected.length) fail(`shard ${index + 1}/${count} has no tests`);

console.error(`Shard ${index + 1}/${count}: ${selected.length} of ${names.length} tests`);
run(["blood", ...(list ? ["--json"] : []), "test", "--exact", "--all-reaching",
  ...(list ? [list] : ["--slowest", "10"]), ...selected.flatMap(name => ["-k", name])], { cwd: ROOT });
