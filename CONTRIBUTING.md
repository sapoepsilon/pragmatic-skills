# Contributing a skill

Thanks for wanting to share a skill. This guide covers what a skill is, how to package it for both Claude Code and Codex, and how to get it merged.

## What belongs here

A skill is a focused, reusable unit of instruction — something the agent loads on demand to do a specific job well. Good candidates:

- **Workflows** — "create a conventional-commit message from staged changes," "open a PR against `main` with a templated body"
- **Domain experts** — "review a Postgres migration for online-DDL safety," "audit a Next.js page for Core Web Vitals"
- **Integrations** — "publish to Cloudflare R2," "open a Linear ticket from a TODO comment"
- **Project recipes** — "deploy this repo's `vercel.json` correctly the first time"

Not a good fit:

- One-off prompts you'd write inline (skills carry overhead — they only pay off if reused)
- Wholesale agent system prompts (those belong in `CLAUDE.md` / `AGENTS.md` in a user's repo)
- Anything that requires unreviewed network calls or hidden state

## Directory layout

Each skill is one plugin under [`plugins/`](../plugins). For a skill named `my-skill`:

```
plugins/my-skill/
├── .claude-plugin/
│   └── plugin.json          # required
├── skills/
│   └── my-skill/
│       └── SKILL.md         # required — Claude Code skill body
├── codex/
│   └── my-skill.md          # optional — Codex prompt
└── README.md                # required — install + usage
```

Naming, manifest and frontmatter rules are enforced by `npm run validate` (schemas in [`schema/`](./schema)); see [`docs/skill-format.md`](./docs/skill-format.md) for the full spec.

## Submitting

1. Fork the repo and create a branch: `add/<skill-name>`.
2. Add your plugin under `plugins/<skill-name>/`.
3. Add a corresponding entry to `.claude-plugin/marketplace.json`. Match `name`, `version`, and `description`.
4. Run `npm install` once (it enables the `.githooks/pre-commit` hook), then `npm run sync && npm run catalog`. Never edit `plugins/pragmatic/skills/` directly: it is generated.
5. Open a PR titled `add: <skill-name> — <one-line description>`.

The pre-commit hook and CI run `npm run check` (validate + bundle + catalog drift).

## Review criteria

A maintainer will look at:

- **Scope** — is the skill focused on one job?
- **Trigger clarity** — does `plugin.json`'s `description` and `SKILL.md`'s frontmatter make it obvious when the agent should invoke it?
- **Safety** — does it shell out, hit the network, or modify state? Document that in the skill's README and add appropriate warnings in the SKILL.md.
- **Portability** — if you shipped a `codex/` prompt, does it actually work in Codex? (Codex prompts are user-invoked, so they read differently than `SKILL.md`.)
- **Originality** — duplicates of existing skills get merged into the original or rejected with feedback.

## License

By contributing, you agree your plugin is licensed under the MIT License (the repo's default) unless your `plugin.json` declares a different OSI-approved license. Plugins with non-OSI licenses or "all rights reserved" won't be accepted.
