import { open } from "@raycast/api";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureDir, resolveClaudePath } from "./claude";
import { prefs, workspaceDir } from "./prefs";

export function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/**
 * Open the conversation in an interactive Claude Code session.
 * A .command file opens in the user's default terminal without needing Automation access.
 */

export async function continueInClaudeCode(sessionId: string): Promise<void> {
  const dir = ensureDir(workspaceDir());
  const bin = resolveClaudePath(prefs().claudePath);
  const file = join(dir, "continue-in-claude-code.command");
  writeFileSync(
    file,
    `#!/bin/zsh -l\ncd ${shellQuote(dir)} || exit 1\nclear\nexec ${shellQuote(bin)} --resume ${shellQuote(sessionId)} --permission-mode default\n`,
  );
  chmodSync(file, 0o755);
  await open(file);
}
