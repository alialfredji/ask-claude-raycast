import { Action, ActionPanel, Color, Detail, Icon, open, openExtensionPreferences, Keyboard } from "@raycast/api";
import { execFile } from "node:child_process";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { useEffect, useState } from "react";
import { childEnv, ensureDir, resolveClaudePath, runClaude, UsageInfo } from "./lib/claude";
import { seconds, usageLine } from "./lib/format";
import { prefs, workspaceDir } from "./lib/prefs";
import { shellQuote } from "./lib/terminal";
import { effortTitle, modelTitle, useModelSettings } from "./lib/models";
import ModelsView from "./models";
import { loadUsage, saveUsage } from "./lib/store";

const exec = promisify(execFile);

interface Status {
  path?: string;
  version?: string;
  loggedIn?: boolean;
  plan?: string;
  error?: string;
}

async function check(): Promise<Status> {
  const p = prefs();
  try {
    const path = resolveClaudePath(p.claudePath);
    const env = childEnv(p.oauthToken);
    const [{ stdout: version }, auth] = await Promise.all([
      exec(path, ["--version"], { env, timeout: 15_000 }),
      exec(path, ["auth", "status"], { env, timeout: 15_000 }).catch((e: { stdout?: string }) => ({
        stdout: e.stdout ?? "{}",
      })),
    ]);
    let info: Record<string, unknown> = {};
    try {
      info = JSON.parse(auth.stdout);
    } catch {
      // older CLI versions print text
    }
    const tier = [info.subscriptionType, info.planTier].filter(Boolean).join(" / ");
    return {
      path,
      version: version.trim(),
      loggedIn: Boolean(info.loggedIn) || Boolean(p.oauthToken),
      plan: tier || undefined,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

async function openSignIn() {
  const dir = ensureDir(workspaceDir());
  const file = join(dir, "sign-in.command");
  const bin = resolveClaudePath(prefs().claudePath);
  writeFileSync(file, `#!/bin/zsh -l\nclear\n${shellQuote(bin)} auth login\n`);
  chmodSync(file, 0o755);
  await open(file);
}

export default function Command() {
  const models = useModelSettings();
  const [status, setStatus] = useState<Status>();
  const [usage, setUsage] = useState<UsageInfo>();
  const [speed, setSpeed] = useState<string>();
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    void check().then(setStatus);
    void loadUsage().then(setUsage);
  }, []);

  const speedTest = async () => {
    setTesting(true);
    setSpeed(undefined);
    const p = prefs();
    try {
      const r = await runClaude(
        {
          prompt: "Reply with the single word: ready",
          systemPrompt: "Reply as briefly as possible.",
          model: models.settings.chat,
          effort: "low",
          claudePath: p.claudePath,
          oauthToken: p.oauthToken,
          cwd: workspaceDir(),
        },
        { onUsage: (u) => void saveUsage(u).then(() => setUsage(u)) },
      ).promise;
      setSpeed(`${modelTitle(r.model)}: first word after ${seconds(r.firstTokenMs)}, done in ${seconds(r.durationMs)}`);
    } catch (e) {
      setSpeed(`Failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setTesting(false);
    }
  };

  const ok = status && !status.error && status.loggedIn;
  const md = !status
    ? "Checking Claude Code…"
    : status.error
      ? `## Claude Code not found\n\n${status.error}\n\nInstall it:\n\n\`\`\`sh\ncurl -fsSL https://claude.ai/install.sh | bash\n\`\`\`\n\nThen sign in by running \`claude\` once in Terminal. If it lives somewhere unusual, set its path in the extension preferences.`
      : !status.loggedIn
        ? `## Sign in to Claude Code\n\nClaude Code is installed but not signed in. Press ↵ to open Terminal and sign in with your Claude account.\n\nIf Raycast can't read the login (rare), run \`claude setup-token\` in Terminal and paste the token into the extension preferences.`
        : `## Ready\n\nRaycast talks to Claude through Claude Code on this Mac, so every request uses your Claude subscription. No API key, no extra cost.\n\n${speed ? `**Speed test:** ${speed}` : "Press ↵ to run a speed test."}`;

  return (
    <Detail
      isLoading={!status || testing}
      markdown={md}
      metadata={
        status && (
          <Detail.Metadata>
            <Detail.Metadata.TagList title="Status">
              <Detail.Metadata.TagList.Item
                text={ok ? "Ready" : status.error ? "Not installed" : "Not signed in"}
                color={ok ? Color.Green : Color.Red}
              />
            </Detail.Metadata.TagList>
            {status.plan && <Detail.Metadata.Label title="Plan" text={status.plan} />}
            {status.version && <Detail.Metadata.Label title="Claude Code" text={status.version} />}
            {status.path && <Detail.Metadata.Label title="Path" text={status.path} />}
            <Detail.Metadata.Separator />
            <Detail.Metadata.Label
              title="Chat"
              text={`${modelTitle(models.settings.chat)} · ${effortTitle(prefs().chatEffort)} effort`}
            />
            <Detail.Metadata.Label
              title="AI Commands"
              text={`${modelTitle(models.settings.command)} · ${effortTitle(prefs().commandEffort)} effort`}
            />
            <Detail.Metadata.Label title="Quick Fix" text={modelTitle(models.settings.quickFix)} />
            {usage && (
              <>
                <Detail.Metadata.Separator />
                <Detail.Metadata.Label title="Usage" text={usageLine(usage) ?? "Unknown"} />
                <Detail.Metadata.Label title="Checked" text={new Date(usage.checkedAt).toLocaleString()} />
              </>
            )}
          </Detail.Metadata>
        )
      }
      actions={
        <ActionPanel>
          {ok && <Action title="Run Speed Test" icon={Icon.Bolt} onAction={speedTest} />}
          {status && !status.error && !status.loggedIn && (
            <Action title="Sign in to Claude" icon={Icon.Person} onAction={openSignIn} />
          )}
          <Action
            title="Check Again"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={() => {
              setStatus(undefined);
              void check().then(setStatus);
            }}
          />
          <Action.Push
            title="Manage Models"
            icon={Icon.ComputerChip}
            shortcut={{ modifiers: ["cmd", "shift"], key: "m" }}
            target={<ModelsView />}
            onPop={models.reload}
          />
          <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
        </ActionPanel>
      }
    />
  );
}
