# Usage details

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
