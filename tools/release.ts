#!/usr/bin/env bun
/**
 * Keep the version of the engine the same in all files that name it.
 *
 *     bun tools/release.ts check            whether they agree, and whether this version is still free
 *     bun tools/release.ts bump 0.0.2       write a new version into all of them
 *
 * VERSION is the source. Right after the tag vX.Y.Z, main gets the next version, so that no checkout passes for a release.
 * See docs/decisions/0104-releases-versioning-and-installation.md.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, capture, fail } from "./lib/run";

const VERSION = "VERSION";
const CLI = "packages/cli/src/version.blood";
const WORKSPACE = "workspace.blood";
const LOCK = "package.lock";
const LICENSE = "packages/core/licenses/blood.txt";

const PLAIN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const ENGINE_LINE = /^(pub const ENGINE_VERSION: str = ")([^"]*)(")/m;
const BLOOD_LINE = /^(pub const BLOOD_TOOLCHAIN: str = ")([^"]*)(")/m;
const TOOLCHAIN_LINE = /^(\s*toolchain: ")([^"]*)(")/m;
/** The package's own version: those of its dependencies are further in. */
const PACKAGE_LINE = /^( {4}version: ")([^"]*)(")/m;

const manifestsOf = (root: string): string[] =>
  readdirSync(join(root, "packages")).sort().map((name) => `packages/${name}/package.blood`).filter((path) => existsSync(join(root, path)));

/** Everything that does not agree in the repository in `root`. */
export function check(root: string): string[] {
  const errors: string[] = [];
  const read = (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n") : "");
  const version = read(VERSION).trim();
  if (!PLAIN.test(version)) return [`${VERSION}: this is no version: "${version}". Write three numbers, as 0.0.1`];
  const expect = (path: string, line: RegExp, wanted: string, fix: string) => {
    const found = read(path).match(line)?.[2];
    if (found !== wanted) errors.push(`${path}: ${found === undefined ? "it names no version" : `it says ${found}`}, not ${wanted}. ${fix}`);
  };
  const again = `Run \`bun tools/release.ts bump ${version}\``;
  expect(CLI, ENGINE_LINE, version, again);
  for (const path of manifestsOf(root)) expect(path, PACKAGE_LINE, version, again);

  const blood = read(WORKSPACE).match(TOOLCHAIN_LINE)?.[2];
  if (!blood) errors.push(`${WORKSPACE}: it pins no version of Blood`);
  else {
    expect(CLI, BLOOD_LINE, blood, again);
    const field = (entry: string, key: string) => entry.match(new RegExp(`^\\s*${key}: "([^"]*)"`, "m"))?.[1];
    const own = [...read(LOCK).matchAll(/^ {4}LockedDep \{\n[^]*?^ {4}\}/gm)].map((m) => m[0]).filter((entry) => field(entry, "url") === "https://github.com/anomalyco/blood.git");
    const wanted = `refs/tags/v${blood}`;
    const commit = own.filter((entry) => field(entry, "ref") === wanted).map((entry) => field(entry, "commit"))[0];
    for (const entry of own) {
      // What only another package of Blood's needs has no ref, and is of the same commit.
      const ref = field(entry, "ref");
      if (ref === undefined ? commit === undefined || field(entry, "commit") !== commit : ref !== wanted) {
        errors.push(`${LOCK}: Blood's package ${field(entry, "name")} is of ${ref ?? `commit ${field(entry, "commit")}`}, not ${wanted}. Run \`blood pkg update\``);
      }
    }
    const told = read(LICENSE).match(/^Blood (\S+)/)?.[1];
    if (told !== blood) errors.push(`${LICENSE}: it is of Blood ${told ?? "(no version)"}, not ${blood}. Write it again (docs/ARCHITECTURE.md, 3.1)`);
  }

  const tagged = capture(["git", "rev-parse", "--verify", "--quiet", `refs/tags/v${version}^{commit}`], root);
  if (tagged && tagged !== capture(["git", "rev-parse", "HEAD"], root)) errors.push(`${VERSION}: v${version} is released already, from ${tagged.slice(0, 12)}. Run \`bun tools/release.ts bump\` with the next version`);
  return errors;
}

/** Writes the version into each file, and the pin of workspace.blood into the CLI. Returns the files that changed. */
export function bump(root: string, version: string): string[] {
  if (!PLAIN.test(version)) throw new Error(`this is no version: "${version}". Write three numbers, as 0.0.2`);
  const blood = readFileSync(join(root, WORKSPACE), "utf8").match(TOOLCHAIN_LINE)?.[2];
  if (!blood) throw new Error(`${WORKSPACE} pins no version of Blood`);
  // All of them are worked out before the first is written.
  const next = new Map([[VERSION, `${version}\n`]]);
  const put = (path: string, line: RegExp, value: string) => {
    const text = next.get(path) ?? readFileSync(join(root, path), "utf8");
    if (!line.test(text)) throw new Error(`${path} has no line for its version`);
    next.set(path, text.replace(line, (_, before, _old, after) => `${before}${value}${after}`));
  };
  put(CLI, ENGINE_LINE, version);
  put(CLI, BLOOD_LINE, blood);
  for (const path of manifestsOf(root)) put(path, PACKAGE_LINE, version);
  const changed = [...next].filter(([path, text]) => !existsSync(join(root, path)) || readFileSync(join(root, path), "utf8") !== text);
  for (const [path, text] of changed) writeFileSync(join(root, path), text);
  return changed.map(([path]) => path);
}

if (import.meta.main) {
  const [verb, given, ...more] = process.argv.slice(2);
  const usage = "usage: bun tools/release.ts check | bump X.Y.Z";
  if (more.length || !(verb === "check" && !given) && !(verb === "bump" && given)) fail(usage, 2);
  if (verb === "bump") {
    try {
      const changed = bump(ROOT, given.replace(/^v/, ""));
      console.log(`${changed.length} files changed`);
    } catch (e) {
      fail(`error: ${(e as Error).message}`, 2);
    }
  }
  const errors = check(ROOT);
  for (const e of errors) console.error(`error: ${e}`);
  if (errors.length) fail(`${errors.length} error${errors.length > 1 ? "s" : ""} in the versions`);
  console.log(`all files say ${readFileSync(join(ROOT, VERSION), "utf8").trim()}`);
}
