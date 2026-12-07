#!/usr/bin/env node
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import YAML from "yaml";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const marketplacePath = join(root, ".claude-plugin", "marketplace.json");
const pluginsDir = join(root, "plugins");
const pluginSchemaPath = join(root, "schema", "plugin.schema.json");
const marketplaceSchemaPath = join(root, "schema", "marketplace.schema.json");

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validatePlugin = ajv.compile(JSON.parse(readFileSync(pluginSchemaPath, "utf8")));
const validateMarketplace = ajv.compile(JSON.parse(readFileSync(marketplaceSchemaPath, "utf8")));

const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const warnings = [];
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

// Report-only: machine-specific paths and private hosts make a public skill
// work on one box only. Move them to a project overlay skill or config.
const HOST_SPECIFIC = [
  [/\/home\/ubuntu\//, "/home/ubuntu/ path"],
  [/\/Users\/[a-z][\w.-]*\//, "/Users/<name>/ path"],
  [/\b192\.168\.\d{1,3}\.\d{1,3}\b/, "192.168.x.x LAN address"],
  [/\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/, "Tailscale 100.64/10 address"],
];

function frontmatter(content) {
  const m = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  try {
    return YAML.parse(m[1]) ?? {};
  } catch (err) {
    return { __error: err.message };
  }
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

if (!existsSync(marketplacePath)) {
  fail(".claude-plugin/marketplace.json", "missing");
} else {
  const marketplace = JSON.parse(readFileSync(marketplacePath, "utf8"));
  if (!validateMarketplace(marketplace)) {
    for (const e of validateMarketplace.errors ?? [])
      fail("marketplace.json", `${e.instancePath || "/"} ${e.message}`);
  }

  for (const p of marketplace.plugins ?? []) {
    if (typeof p.source === "string") {
      const resolved = resolve(root, p.source);
      if (!existsSync(resolved)) {
        fail(`marketplace.json:${p.name}`, `source path does not exist: ${p.source}`);
      }
    }
  }
}

const pluginDirs = existsSync(pluginsDir)
  ? readdirSync(pluginsDir).filter((name) => {
      const p = join(pluginsDir, name);
      return statSync(p).isDirectory() && !name.startsWith(".");
    })
  : [];

const skillDirs = new Map();

for (const pluginName of pluginDirs) {
  const pluginDir = join(pluginsDir, pluginName);
  const manifestPath = join(pluginDir, ".claude-plugin", "plugin.json");

  if (!existsSync(manifestPath)) {
    fail(pluginName, "missing .claude-plugin/plugin.json");
    continue;
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (err) {
    fail(pluginName, `plugin.json is not valid JSON: ${err.message}`);
    continue;
  }

  if (!validatePlugin(manifest)) {
    for (const e of validatePlugin.errors ?? [])
      fail(`${pluginName}/plugin.json`, `${e.instancePath || "/"} ${e.message}`);
    continue;
  }
  if (manifest.name !== pluginName) {
    fail(pluginName, `plugin.json name (${manifest.name}) must match directory name`);
  }

  const skillsDir = join(pluginDir, "skills");
  if (existsSync(skillsDir)) {
    for (const skillName of readdirSync(skillsDir)) {
      const skillDir = join(skillsDir, skillName);
      if (!statSync(skillDir).isDirectory()) continue;
      const skillPath = join(skillDir, "SKILL.md");
      if (!existsSync(skillPath)) {
        fail(`${pluginName}/skills/${skillName}`, "missing SKILL.md");
        continue;
      }
      const where = `${pluginName}/skills/${skillName}/SKILL.md`;
      const content = readFileSync(skillPath, "utf8");
      const fm = frontmatter(content);
      if (fm === null) {
        fail(where, "missing YAML frontmatter");
      } else if (fm.__error) {
        fail(where, `frontmatter is not valid YAML: ${fm.__error}`);
      } else {
        if (typeof fm.description !== "string" || fm.description.trim() === "")
          fail(where, "frontmatter needs a non-empty description");
        if (fm.name !== undefined && fm.name !== skillName)
          fail(where, `frontmatter name (${fm.name}) must match directory name`);
      }
      if (pluginName === "pragmatic") continue;
      if (skillDirs.has(skillName)) fail(where, `skill name ${skillName} is defined twice`);
      skillDirs.set(skillName, skillDir);
      for (const file of filesUnder(skillDir).filter((f) => f.endsWith(".md"))) {
        const lines = readFileSync(join(skillDir, file), "utf8").split("\n");
        lines.forEach((line, i) => {
          for (const [re, label] of HOST_SPECIFIC)
            if (re.test(line)) warn(`${pluginName}/skills/${skillName}/${file}:${i + 1}`, `host-specific ${label}`);
        });
      }
    }
  }
}

// Bundle parity (plugins/pragmatic/skills vs canonical copies) is checked by
// `node scripts/sync-bundle.mjs --check`, which `npm run check` and CI run next.

if (warnings.length > 0) {
  console.warn(`${warnings.length} warning(s) (report-only, not failing the build):`);
  for (const w of warnings) console.warn(`  - ${w}`);
}

if (errors.length > 0) {
  console.error(`Validation failed with ${errors.length} error(s):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`Validated ${pluginDirs.length} plugin(s). All good.`);
