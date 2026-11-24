import { Action, ActionPanel, Form, Icon, showToast, Toast, useNavigation } from "@raycast/api";
import { useState } from "react";
import { ClaudeError, Effort, runClaude } from "../lib/claude";
import { seconds } from "../lib/format";
import { EFFORTS, ModelOption, addCustomModel, modelTitle } from "../lib/models";
import { prefs, workspaceDir } from "../lib/prefs";

/** Sends a one-word request so a typo'd model ID fails here, not mid-chat. */
export async function testModel(id: string): Promise<{ ok: boolean; message: string; resolved?: string }> {
  const p = prefs();
  try {
    const r = await runClaude({
      prompt: "Reply with the single word: ok",
      systemPrompt: "Reply as briefly as possible.",
      model: id,
      effort: "low",
      claudePath: p.claudePath,
      oauthToken: p.oauthToken,
      cwd: workspaceDir(),
    }).promise;
    return { ok: true, resolved: r.model, message: `${r.model ?? id} answered in ${seconds(r.durationMs)}` };
  } catch (e) {
    const msg = e instanceof ClaudeError ? (e.details ?? e.message) : String(e);
    return { ok: false, message: msg.split("\n")[0].slice(0, 200) };
  }
}

export function AddModelForm({ onAdded, initialId }: { onAdded?: (id: string) => void; initialId?: string }) {
  const { pop } = useNavigation();
  const [idError, setIdError] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
    <Form
      navigationTitle="Add Model"
      isLoading={busy}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Test and Add Model"
            icon={Icon.Plus}
            onSubmit={async (v: { id: string; name: string }) => {
              const id = v.id.trim();
              if (!id) {
                setIdError("Enter a model ID or alias");
                return;
              }
              setBusy(true);
              const toast = await showToast({ style: Toast.Style.Animated, title: `Testing ${id}…` });
              const r = await testModel(id);
              setBusy(false);
              if (!r.ok) {
                toast.style = Toast.Style.Failure;
                toast.title = "Model didn't work";
                toast.message = r.message;
                setIdError(r.message);
                return;
              }
              await addCustomModel(id, v.name);
              toast.style = Toast.Style.Success;
              toast.title = "Model added";
              toast.message = r.message;
              onAdded?.(id);
              pop();
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="id"
        title="Model ID"
        placeholder="claude-sonnet-4-5, opus, sonnet[1m]…"
        defaultValue={initialId}
        error={idError}
        onChange={() => setIdError(undefined)}
        autoFocus
      />
      <Form.TextField id="name" title="Display Name" placeholder="Optional, e.g. Sonnet 4.5" />
      <Form.Description
        title="Accepted"
        text={
          "Anything `claude --model` accepts: aliases (sonnet, opus, haiku, fable, opusplan, sonnet[1m]) or full model IDs. " +
          "It's tested with a one-word request before it's saved."
        }
      />
    </Form>
  );
}

export function RegenerateWithSubmenu({ models, onPick }: { models: ModelOption[]; onPick: (id: string) => void }) {
  return (
    <ActionPanel.Submenu
      title="Regenerate with…"
      icon={Icon.Switch}
      shortcut={{ modifiers: ["cmd", "shift"], key: "r" }}
    >
      {models.map((m) => (
        <Action key={m.id} title={m.hint ? `${m.title} — ${m.hint}` : m.title} onAction={() => onPick(m.id)} />
      ))}
    </ActionPanel.Submenu>
  );
}

export function EffortSubmenu({
  value,
  onPick,
  title = "Reasoning Effort…",
}: {
  value?: Effort;
  onPick: (e: Effort) => void;
  title?: string;
}) {
  return (
    <ActionPanel.Submenu title={title} icon={Icon.Gauge} shortcut={{ modifiers: ["cmd", "shift"], key: "e" }}>
      {EFFORTS.map((e) => (
        <Action
          key={e.value}
          title={e.title}
          icon={e.value === value ? Icon.CheckCircle : Icon.Circle}
          onAction={() => {
            onPick(e.value);
            void showToast({ style: Toast.Style.Success, title: `Effort: ${e.title}` });
          }}
        />
      ))}
    </ActionPanel.Submenu>
  );
}

export function ChangeModelSubmenu({
  models,
  value,
  onPick,
}: {
  models: ModelOption[];
  value?: string;
  onPick: (id: string) => void;
}) {
  return (
    <ActionPanel.Submenu title="Change Model…" icon={Icon.ComputerChip} shortcut={{ modifiers: ["cmd"], key: "m" }}>
      {models.map((m) => (
        <Action
          key={m.id}
          title={m.hint ? `${m.title} — ${m.hint}` : m.title}
          icon={m.id === value ? Icon.CheckCircle : Icon.Circle}
          onAction={() => {
            onPick(m.id);
            void showToast({ style: Toast.Style.Success, title: `Model: ${modelTitle(m.id)}` });
          }}
        />
      ))}
    </ActionPanel.Submenu>
  );
}
