# Skill format

Each skill ships as a Claude Code plugin under `plugins/<name>/`. Codex support is optional and lives alongside, inside the same plugin directory.

## Layout

```
plugins/<name>/
├── .claude-plugin/
│   └── plugin.json          # required — Claude Code plugin manifest
├── skills/
│   └── <name>/
│       └── SKILL.md         # required — the skill itself
├── codex/                   # optional — Codex prompt for the same behavior
│   └── <name>.md
└── README.md                # required — install + usage
```

Plus the bundle plugin:

```
plugins/pragmatic/
├── .claude-plugin/plugin.json
├── skills/
│   └── <skill>/SKILL.md     # mirror of each individual plugin's canonical SKILL.md
└── README.md
```

The bundle's skill directories are **generated copies**, not symlinks (so Claude Code can copy the plugin cleanly into its plugin cache). Never edit `plugins/pragmatic/skills/` by hand: edit the canonical `plugins/<name>/skills/` copy and run `npm run sync`. `npm run check`, the pre-commit hook and CI fail on any drift, missing or stale bundle skill.

## `plugin.json`

Authoritative schema: [`schema/plugin.schema.json`](../schema/plugin.schema.json). Minimum viable:

```json
{
  "name": "muchotexto",
  "description": "Compress responses to the tightest faithful length.",
  "version": "0.1.0",
  "author": { "name": "your-handle" },
  "license": "MIT",
  "keywords": ["brevity", "communication"]
}
```

`name` must match the directory name (`npm run validate` enforces it). Bump `version` on every change merged to `main` — Claude Code only delivers updates to users when this field changes (or when the commit SHA changes if `version` is omitted).

## `SKILL.md`

Plain Claude Code skill file. YAML frontmatter at the top:

```markdown
---
name: <name>
description: One-line summary. Used by the model to decide when to invoke.
---

[Skill body. Markdown. May reference other files in this skills/<name>/ directory.]
```

`npm run validate` requires a non-empty `description` and, if `name` is present, that it equals the directory name. Keep `name`: Droid needs it. It also warns (report-only) on machine-specific paths and private IPs in skill text; put those in a project overlay skill instead.

## `codex/<name>.md` (optional)

A plain markdown file matching what Codex expects: the content is injected as the user's message when they type `/<name>`. Use `$ARGUMENTS` to capture text the user typed after the slash command.

If you don't want to support Codex, omit the `codex/` directory entirely — the catalog will reflect that.

## `marketplace.json`

The top-level [`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json) lists every plugin in the registry, including the `pragmatic` bundle. New plugins must be added to this file. Schema: [`schema/marketplace.schema.json`](../schema/marketplace.schema.json).

## Versioning

Follow semver:
- **Major** — breaking changes to the trigger contract or required permissions
- **Minor** — new capabilities, backward-compatible
- **Patch** — wording fixes, internal tweaks

When bumping a skill, bump the same version in both its `plugin.json` and in its marketplace entry, then run `npm run sync && npm run catalog && npm run check`.
