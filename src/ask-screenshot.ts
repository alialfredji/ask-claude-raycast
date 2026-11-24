import { closeMainWindow, environment, launchCommand, LaunchProps, LaunchType, showHUD } from "@raycast/api";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

function cleanup(dir: string) {
  // Keep the last 50 screenshots so chat history can still show them.
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".png"))
    .map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (const { f } of files.slice(50)) unlinkSync(join(dir, f));
}

/** Select an area of the screen, then ask Claude about it. */
export default async function Command(props: LaunchProps<{ arguments: Arguments.AskScreenshot }>) {
  await closeMainWindow();
  const dir = join(environment.supportPath, "screenshots");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const file = join(dir, `shot-${Date.now()}.png`);
  try {
    // -i: interactive area/window selection (Space toggles window mode), -x: no sound.
    await run("/usr/sbin/screencapture", ["-i", "-x", file]);
  } catch {
    // Escape also lands here on some macOS versions.
  }
  if (!existsSync(file)) {
    await showHUD("Screenshot cancelled");
    return;
  }
  cleanup(dir);
  await launchCommand({
    name: "ask",
    type: LaunchType.UserInitiated,
    context: { imagePath: file, prompt: props.arguments?.question?.trim() || undefined },
  });
}
