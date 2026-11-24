import { Clipboard, getSelectedText, showHUD, showToast, Toast } from "@raycast/api";
import { ClaudeError, runClaude } from "./lib/claude";
import { prefs, workspaceDir } from "./lib/prefs";
import { commandSystemPrompt } from "./lib/prompts";
import { loadModelSettings } from "./lib/models";
import { expandTemplate } from "./lib/placeholders";
import { loadCommand, saveUsage } from "./lib/store";

/**
 * Like Raycast's Quick Fix: select text anywhere, press the hotkey, and the
 * corrected text replaces the selection. No window opens.
 */
export default async function Command() {
  let selection = "";
  try {
    selection = await getSelectedText();
  } catch {
    // handled below
  }
  if (!selection.trim()) {
    await showHUD("Select some text first");
    return;
  }
  const p = prefs();
  // Uses your edited "Fix Spelling and Grammar" prompt, if you changed it.
  const [fix, models] = await Promise.all([loadCommand("fix-spelling-grammar"), loadModelSettings()]);
  if (!fix) return;
  const toast = await showToast({ style: Toast.Style.Animated, title: "Fixing spelling and grammar…" });
  try {
    const result = await runClaude(
      {
        prompt: expandTemplate(fix.prompt, { selection }),
        systemPrompt: commandSystemPrompt("replace", p.customInstructions),
        model: fix.model || models.quickFix,
        effort: fix.effort ?? "low",
        claudePath: p.claudePath,
        oauthToken: p.oauthToken,
        cwd: workspaceDir(),
      },
      { onUsage: (u) => void saveUsage(u) },
    ).promise;
    const fixed = result.text.trim() ? result.text : selection;
    // Keep the trailing newline situation of the original selection.
    const out = selection.endsWith("\n") && !fixed.endsWith("\n") ? `${fixed}\n` : fixed;
    await toast.hide();
    if (out === selection) {
      await showHUD("Looks good, nothing to fix");
      return;
    }
    await Clipboard.paste(out);
    await showHUD("Fixed");
  } catch (e) {
    const err = e instanceof ClaudeError ? e : new ClaudeError(String(e), "failed");
    toast.style = Toast.Style.Failure;
    toast.title = err.message;
    toast.message = err.details?.slice(0, 200);
  }
}
