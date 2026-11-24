# Plan: Ask Claude for Raycast

Goal: Raycast AI's speed and flow (Quick AI, AI Commands, chat), billed to Ali's existing Claude Max plan.

## Decision: transport

| Option | Verdict |
|---|---|
| claude.ai web API (reverse-engineered) | ✗ Breaks easily, against the terms, needs cookie handling |
| Subscription OAuth token sent straight to the Anthropic API | ✗ Only allowed through Claude Code; risks the account |
| Raycast's own "Bring Your Own Subscription" | Works, but needs a paid Raycast plan |
| **`claude -p` (Claude Code CLI), lean flags, stream-json** | ✓ Supported, uses the subscription, ~1.1–1.5 s to first words |

Measured on 2026-11-24 (Claude Code 2.1.331, Max 5x):

- Default `claude -p` takes 5.5 s, because it loads MCP servers, hooks, plugins and CLAUDE.md.
- The lean flags bring that to 2.0–2.4 s end to end. The CLI itself starts in about 0.22 s, and the first token arrives in 1.1–1.5 s.
- Resume, images via stream-json input, WebSearch, and `--resume-session-at` + `--fork-session` (regenerate) all work.
- `--bare` can't be used: it ignores the OAuth/keychain login.
- The `rate_limit_event` in the stream reports 5-hour and weekly utilization for free.

## Phase 1: built (v0.1)

- [x] CLI engine: lean flags, streaming deltas, thinking and web-search status, abort, error classification (not found / not signed in / limit / missing session)
- [x] Ask Claude: chat in a List, model dropdown, follow-ups through `--resume`, fallback-command text, optional "continue the last chat within N minutes"
- [x] Regenerate (branched), regenerate with another model, stop, edit question, copy code block, copy conversation
- [x] Web search toggle per chat
- [x] Continue in Claude Code (Terminal, `claude --resume`)
- [x] 13 built-in AI commands as top-level commands (hotkey-able), with clipboard fallback
- [x] Replace-mode result view: ↵ replaces the selection, ⌘D word diff, ⌘O original, ⌘J continue as chat
- [x] Quick Fix: fixes the selection in place with no window (Haiku, ~2 s)
- [x] Ask About Screen Area: `screencapture -i`, image sent to Claude
- [x] AI Commands manager: create, edit, duplicate, delete custom commands, Raycast placeholders and modifiers, quicklinks for hotkeys
- [x] Chat History: grouped by date, search, reopen, continue, delete
- [x] Setup and Usage: install and sign-in check, plan, usage, speed test, sign-in helper
- [x] Unit tests (templates, diff, args) and a live engine test (stream, resume, branch, abort, missing session)

## Phase 1.1: built

- [x] Fix sign-in inside Raycast (child env lacked `USER`), fix StrictMode abort
- [x] Edit built-in commands in place (stored as overrides, Reset to Default), plus edit from the result view
- [x] Per-command model and reasoning effort; per-chat effort (⇧⌘E); regenerate with another effort
- [x] Any model: Models screen with defaults per slot, Add Model with a live test, custom models in every picker

## Phase 2: next

- [ ] Hands-on pass of the new screens (Models, command editing). Ask was verified in Raycast; links from outside Raycast stop at its "Request to run" prompt.
- [ ] Menu-bar command showing 5-hour and weekly usage, from the cached `rate_limit_event`, so it costs nothing
- [ ] Attach a clipboard image or file to Ask (⌘⇧A)
- [ ] Pinned and renamed chats; export a chat to Obsidian
- [ ] Per-command "creativity" (temperature isn't exposed by the CLI; map it to prompt hints)
- [ ] Optional warm process (`--input-format stream-json`, kept alive) if first-token time ever matters. Today the CLI starts in 0.2 s, so it doesn't.
- [ ] Import Raycast AI Command JSON exports
