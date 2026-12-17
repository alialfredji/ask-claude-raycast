# Ask Claude for Raycast

Raycast-style Quick AI, AI Commands and chat, running on your own Claude subscription (Pro or Max) through the local Claude Code CLI.

- For Raycast users with a Claude Pro or Max plan.
- No API key and no Raycast Pro needed.
- Every request counts against your normal Claude plan limits.

## Quick start

Requirements: macOS, Raycast, Node 22+, and Claude Code installed and signed in (`claude` works in Terminal).

```sh
git clone https://github.com/alialfredji/ask-claude-raycast.git
cd ask-claude-raycast
npm install
npm run install:local   # builds and adds the extension to Raycast
```

Then open **Setup and Usage** in Raycast and press ↵ to run a speed test.

## Usage

| Command | What it does |
|---|---|
| **Ask Claude** | Quick AI plus chat. Type, press ↵, keep asking follow-ups. Takes an optional argument. |
| **Quick Fix Spelling and Grammar** | Fixes the selection in place, with no window. Give it a hotkey. |
| **Ask About Screen Area** | Drag over part of the screen, then ask about it. |
| Fix Spelling and Grammar, Improve Writing, Make Shorter, Make Longer, Change Tone, Translate | Rewrite the selected text. ↵ replaces the selection. ⌘D shows a diff. |
| Summarize, Explain This in Simple Terms, Ask About Selected Text, Find Bugs in Code, Explain Code | Answer about the selected text. |
| Summarize Webpage, Ask About Webpage | Use the front browser tab. Needs the Raycast browser extension. |
| **AI Commands** | Run, **edit** (⌘E, built-ins too, with Reset to Default) and create commands. Each command can have its own model and reasoning effort. Placeholders: `{selection}` `{clipboard}` `{browser-tab}` `{argument name="x"}` `{date}`. ⇧⌘L creates a quicklink you can bind to a hotkey. |
| **Models** | Pick the default model for Chat, AI Commands and Quick Fix. **Add any model ID** (`claude-sonnet-4-5`, `opusplan`, `sonnet[1m]`…); it's tested before it's saved. |
| **Chat History** | Search, reopen, continue or delete past chats. |
| **Setup and Usage** | Install and sign-in check, plan, 5-hour and weekly usage, speed test. |

If nothing is selected, commands fall back to the clipboard. You can turn that off in preferences.

## How it works

Each request starts `claude -p` with no tools, MCP servers, hooks, plugins, skills or CLAUDE.md.
The answer streams back and shows in Raycast as it arrives, first words in about 1 to 1.5 s.
Follow-ups resume the same Claude Code session.

## Docs

- [Usage details](docs/usage.md): recommended setup, shortcuts, preferences, troubleshooting.
- [How it works and development](docs/how-it-works.md): the CLI engine, tests, code map.
- [Plan](docs/PLAN.md)
