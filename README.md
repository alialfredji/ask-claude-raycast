# Ask Claude for Raycast

Raycast-style Quick AI, AI Commands and chat, running on **your own Claude subscription** (Pro or Max) through the local Claude Code CLI. No API key and no Raycast Pro.

## How it works

Each request starts `claude -p` in a stripped-down mode: no tools, MCP servers, hooks, plugins, skills or CLAUDE.md, with a system prompt of its own.

- The answer streams back as `stream-json` and renders in Raycast as it arrives.
- The first words show up in about **1.1–1.5 s**, and a full text fix takes about 2 s.
- Follow-ups resume the same Claude Code session, so context is kept on Claude's side.
- Regenerate branches from the previous message (`--resume-session-at` + `--fork-session`), so the discarded answer never leaks into the new one.

```
Raycast command ──spawn──▶ claude -p --input-format stream-json --output-format stream-json
                           --tools "" --setting-sources "" --strict-mcp-config …
       ▲                                   │
       └──── text deltas, usage, session ◀─┘   (your claude.ai login from Claude Code)
```

Why not claude.ai directly? There is no public claude.ai API. Scraping the web app breaks easily and goes against the terms, and subscription tokens only work through Claude Code. The CLI is the supported path and it's fast.

## Install

Requirements: macOS, Raycast, Node 22+, and Claude Code installed and signed in (`claude` works in Terminal).

```sh
cd ~/dev/projects/ask-claude-raycast
npm install
npm run install:local   # builds and adds the extension to Raycast
```

Then open **Setup and Usage** in Raycast and press ↵ to run a speed test.

## Commands

| Command | What it does |
|---|---|
| **Ask Claude** | Quick AI plus chat. Type, press ↵, keep asking follow-ups. Takes an optional argument. |
| **Quick Fix Spelling and Grammar** | Fixes the selection in place, with no window. Give it a hotkey. |
| **Ask About Screen Area** | Drag over part of the screen, then ask about it. |
| Fix Spelling and Grammar · Improve Writing · Make Shorter · Make Longer · Change Tone · Translate | Rewrite the selected text. ↵ replaces the selection. ⌘D shows a diff. |
| Summarize · Explain This in Simple Terms · Ask About Selected Text · Find Bugs in Code · Explain Code | Answer about the selected text. |
| Summarize Webpage · Ask About Webpage | Use the front browser tab. Needs the Raycast browser extension. |
| **AI Commands** | Run, **edit** (⌘E, built-ins too, with Reset to Default) and create commands. Each command can have its own model and reasoning effort. Placeholders: `{selection}` `{clipboard}` `{browser-tab}` `{argument name="x"}` `{date}`. ⇧⌘L creates a quicklink you can bind to a hotkey. |
| **Models** | Pick the default model for Chat, AI Commands and Quick Fix. **Add any model ID** (`claude-sonnet-4-5`, `opusplan`, `sonnet[1m]`…); it's tested before it's saved. |
| **Chat History** | Search, reopen, continue or delete past chats. |
| **Setup and Usage** | Install and sign-in check, plan, 5-hour and weekly usage, speed test. |

If nothing is selected, commands fall back to the clipboard. You can turn that off in preferences.

## Recommended setup (feels like Raycast AI)

1. **Fallback command:** Raycast Settings → Extensions → Ask Claude → enable *Ask Claude* as a fallback. Now you can type any question in root search and press ↵ on "Ask Claude".
2. **Hotkeys:** for example ⌥Space for *Ask Claude*, ⌃⌥F for *Quick Fix*, ⌃⌥I for *Improve Writing*, ⌃⌥S for *Ask About Screen Area*.
3. **Aliases:** for example `c` for Ask Claude and `t` for Translate.

## Shortcuts in a chat or result

| Keys | Action |
|---|---|
| ↵ | Send. With an empty input: copy or paste the answer (preference) |
| ⌘R / ⇧⌘R | Regenerate / Regenerate with another model |
| ⌘. | Stop |
| ⌘J | Continue a command result as a chat |
| ⌘E | Put the question back in the input to edit it |
| ⌥⌘C / ⇧⌘C | Copy the first code block / the whole conversation |
| ⇧⌘W | Turn web search on or off (search only; Claude can't fetch arbitrary URLs) |
| ⇧⌘E | Reasoning effort for this chat (Low → Max), or regenerate a result with another effort |
| ⇧⌘M | Add a model (chat) |
| ⇧⌘, | Edit the command that produced this result |
| ⌘D / ⌘O | Show changes / show the original (rewrite commands) |
| ⇧⌘T | Continue in Claude Code (opens Terminal with `claude --resume`) |
| ⌘N / ⌘Y | New chat / chat history |

The model dropdown sits in the search bar and lists built-in aliases (`sonnet`, `opus`, `haiku`, `fable`) plus every model you've added. Default models live in the **Models** command, not in preferences, so any model ID can be a default.

## Preferences

Set per extension:

- Default reasoning effort for chat and for AI commands (Low is the default, for speed). Commands and chats can override it.
- What ↵ does: copy or paste.
- Continue the last chat within 5, 15 or 60 minutes (like Quick AI).
- Clipboard fallback and web search default.
- Custom instructions, added to every request.
- CLI path.
- An optional `claude setup-token` token, only needed if Raycast can't use your normal Claude Code login.

## Troubleshooting

- **"Claude Code CLI not found":** set *Claude CLI Path* (run `which claude` in Terminal to find it).
- **"Not signed in":** run `claude` in Terminal and sign in. If Raycast still can't read the login, run `claude setup-token` and paste the token into preferences.
- **Screenshot command shows nothing:** give Raycast Screen Recording access in System Settings → Privacy & Security.
- **Usage:** every request counts against your normal Claude plan limits. See *Setup and Usage*.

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

See [docs/PLAN.md](docs/PLAN.md) for the roadmap.
