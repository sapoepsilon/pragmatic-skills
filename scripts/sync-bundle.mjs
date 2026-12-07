#!/usr/bin/env node
// Generates plugins/pragmatic/skills/ from the canonical plugins/<plugin>/skills/<skill>/ dirs.
// The bundle is build output: never edit it by hand.
//   npm run sync           rewrite the bundle
//   npm run sync -- --check  report drift (changed, missing, stale) and exit 1; writes nothing
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pluginsDir = join(root, "plugins");
const bundleDir = join(pluginsDir, "pragmatic");
const bundleSkillsDir = join(bundleDir, "skills");

const checkOnly = process.argv.includes("--check");

if (!existsSync(bundleDir)) {
  console.error("No pragmatic bundle directory found.");
  process.exit(1);
}

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push(relative(dir, path));
    }
  };
  walk(dir);
  return files.sort();
}

function directoriesMatch(a, b) {
  const aFiles = filesUnder(a);
  const bFiles = filesUnder(b);
  if (aFiles.length !== bFiles.length) return false;
  for (let i = 0; i < aFiles.length; i++) {
    if (aFiles[i] !== bFiles[i]) return false;
    if (!readFileSync(join(a, aFiles[i])).equals(readFileSync(join(b, bFiles[i])))) return false;
  }
  return true;
}

if (!checkOnly) mkdirSync(bundleSkillsDir, { recursive: true });
let updated = 0;
const present = new Map();
const drift = [];

for (const pluginName of readdirSync(pluginsDir)) {
  if (pluginName === "pragmatic") continue;
  const pluginDir = join(pluginsDir, pluginName);
  if (!statSync(pluginDir).isDirectory()) continue;

  const srcSkillsDir = join(pluginDir, "skills");
  if (!existsSync(srcSkillsDir)) continue;

  for (const skillName of readdirSync(srcSkillsDir)) {
    const srcDir = join(srcSkillsDir, skillName);
    const skillPath = join(srcDir, "SKILL.md");
    if (!statSync(srcDir).isDirectory() || !existsSync(skillPath)) continue;
    if (present.has(skillName)) {
      console.error(
        `skill name collision: ${skillName} exists in plugins/${present.get(skillName)} and plugins/${pluginName}`,
      );
      process.exit(1);
    }
    present.set(skillName, pluginName);
    const dstDir = join(bundleSkillsDir, skillName);
    if (directoriesMatch(srcDir, dstDir)) continue;
    const src = relative(root, srcDir);
    drift.push(
      existsSync(dstDir)
        ? `pragmatic/skills/${skillName} differs from ${src}`
        : `pragmatic/skills/${skillName} missing (source: ${src})`,
    );
    if (!checkOnly) {
      rmSync(dstDir, { recursive: true, force: true });
      cpSync(srcDir, dstDir, { recursive: true, preserveTimestamps: false });
      updated++;
    }
  }
}

const bundled = existsSync(bundleSkillsDir) ? readdirSync(bundleSkillsDir) : [];
for (const skillName of bundled) {
  if (present.has(skillName)) continue;
  drift.push(`pragmatic/skills/${skillName} has no canonical source`);
  if (!checkOnly) {
    rmSync(join(bundleSkillsDir, skillName), { recursive: true, force: true });
    console.warn(`removed stale pragmatic/skills/${skillName} (no canonical plugin source)`);
  }
}

if (checkOnly) {
  if (drift.length > 0) {
    console.error(`Bundle is out of sync (${drift.length}). Edit the canonical plugins/<plugin>/skills/ copy, then run 'npm run sync':`);
    for (const d of drift) console.error(`  - ${d}`);
    process.exit(1);
  }
  console.log(`Bundle in sync: ${present.size} skills.`);
} else {
  console.log(`Bundle synced. ${updated} skill director${updated === 1 ? "y" : "ies"} updated.`);
}
