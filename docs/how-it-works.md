# How it works

Each request starts `claude -p` in a stripped-down mode: no tools, MCP servers, hooks, plugins, skills or CLAUDE.md, with a system prompt of its own.

- The answer streams back as `stream-json` and renders in Raycast as it arrives.
- The first words show up in about **1.1 to 1.5 s**, and a full text fix takes about 2 s.
- Follow-ups resume the same Claude Code session, so context is kept on Claude's side.
- Regenerate branches from the previous message (`--resume-session-at` + `--fork-session`), so the discarded answer never leaks into the new one.

```
Raycast command ──spawn──▶ claude -p --input-format stream-json --output-format stream-json
                           --tools "" --setting-sources "" --strict-mcp-config …
       ▲                                   │
       └──── text deltas, usage, session ◀─┘   (your claude.ai login from Claude Code)
```

Why not claude.ai directly? There is no public claude.ai API. Scraping the web app breaks easily and goes against the terms, and subscription tokens only work through Claude Code. The CLI is the supported path and it's fast.

## Development

```sh
npm run dev          # ray develop, hot reload in Raycast
npm run typecheck && npm run lint
npm test             # unit tests + live CLI engine test (uses a few tiny Haiku requests)
```

Code map:

- `src/lib/claude.ts`: CLI engine (spawn, stream parsing, errors, usage).
- `src/hooks/useChat.ts`: conversation state, throttled streaming, regenerate and resume fallback.
- `src/components/ChatView.tsx`: Quick AI and chat UI.
- `src/components/RunCommand.tsx`: AI command result view.
- `src/lib/prompts.ts`: system prompts and built-in commands.
- `src/lib/template.ts`: placeholders.

See [PLAN.md](PLAN.md) for the roadmap.
