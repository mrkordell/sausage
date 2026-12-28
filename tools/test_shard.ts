/** Run one part of the workspace test plan with the pinned Blood CLI. */
import { ROOT, fail } from "./lib/run";
import { parseArgs } from "node:util";

const { positionals: [indexArg, countArg, ...extra], values } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: { list: { type: "boolean" }, timeout: { type: "string", multiple: true } },
});
const index = Number(indexArg);
const count = Number(countArg);
if (!Number.isSafeInteger(index) || !Number.isSafeInteger(count) || index < 0 || index >= count ||
    extra.length) {
  fail("usage: bun tools/test_shard.ts INDEX COUNT [--list] [--timeout TEST=SEC] (INDEX starts at zero)", 2);
}

const plan = Bun.spawnSync(["blood", "--json", "test", "--list"], { cwd: ROOT, stderr: "inherit" });
if (plan.exitCode !== 0) fail(plan.stdout.toString(), plan.exitCode || 1);
const { choices } = JSON.parse(plan.stdout.toString()) as { choices: { name: string }[] };
const names = choices.map(({ name }) => name).sort();
const known = new Set(names);
if (known.size !== names.length) fail("Blood listed duplicate test names; exact-name sharding would run them more than once");
const selected = names.filter((_, position) => position % count === index);
if (!selected.length) fail(`shard ${index + 1}/${count} has no tests`);
const picked = new Set(selected);
const timeouts = (values.timeout ?? []).flatMap(timeout => {
  const separator = timeout.lastIndexOf("=");
  const name = timeout.slice(0, separator);
  if (separator < 0 || !known.has(name)) fail(`timeout does not name a workspace test: ${timeout}`, 2);
  return picked.has(name) ? ["--timeout", timeout] : [];
});

console.error(`Shard ${index + 1}/${count}: ${selected.length} of ${names.length} tests`);
const result = Bun.spawnSync(["blood", ...(values.list ? ["--json"] : []), "test", "--exact", "--all-reaching",
  ...(values.list ? ["--list"] : ["--slowest", "10", ...timeouts]),
  ...selected.flatMap(name => ["-k", name])], { cwd: ROOT, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
if (result.exitCode !== 0) fail(`Blood shard ${index + 1}/${count} failed`, result.exitCode || 1);
