import { Action, ActionPanel, Alert, confirmAlert, Form, Icon, showToast, Toast, useNavigation } from "@raycast/api";
import { useState } from "react";
import type { Effort } from "../lib/claude";
import { EFFORTS, addCustomModel, effortTitle, modelOptions, modelTitle, useModelSettings } from "../lib/models";
import { prefs } from "../lib/prefs";
import { AICommand, OutputMode, findBuiltIn } from "../lib/prompts";
import { newId, resetOverride, saveCustomCommand, saveOverride } from "../lib/store";
import { testModel } from "./ModelPieces";

interface Values {
  title: string;
  prompt: string;
  output: OutputMode;
  model: string;
  customModel?: string;
  effort: string;
}

const OTHER = "__other__";

/**
 * Create or edit an AI command. Built-in commands are edited in place (saved as an
 * override that "Reset to Default" removes); duplicates and new commands are saved as your own.
 */
export default function CommandForm({ initial, onSaved }: { initial?: AICommand; onSaved?: () => void }) {
  const { pop } = useNavigation();
  const { settings } = useModelSettings();
  const isBuiltIn = Boolean(initial?.builtIn && initial.id);
  const [model, setModel] = useState(initial?.model ?? "default");
  const [errors, setErrors] = useState<{ prompt?: string; customModel?: string }>({});
  const [busy, setBusy] = useState(false);
  const options = modelOptions(initial?.model, settings);
  const p = prefs();

  const submit = async (v: Values) => {
    if (!v.prompt.trim()) {
      setErrors({ prompt: "Write a prompt" });
      return;
    }
    let chosen: string | undefined = v.model === "default" ? undefined : v.model;
    if (v.model === OTHER) {
      const id = v.customModel?.trim();
      if (!id) {
        setErrors({ customModel: "Enter a model ID" });
        return;
      }
      setBusy(true);
      const r = await testModel(id);
      setBusy(false);
      if (!r.ok) {
        setErrors({ customModel: r.message });
        return;
      }
      await addCustomModel(id);
      chosen = id;
    }
    const fields = {
      title: v.title.trim() || "Untitled Command",
      prompt: v.prompt,
      output: v.output,
      model: chosen,
      effort: v.effort === "inherit" ? undefined : (v.effort as Effort),
    };
    if (isBuiltIn && initial) {
      await saveOverride(initial.id, fields);
    } else {
      await saveCustomCommand({
        ...fields,
        id: initial?.id && !initial.builtIn ? initial.id : newId(),
        icon: initial?.icon ?? Icon.Stars,
      });
    }
    await showToast({ style: Toast.Style.Success, title: "Command saved", message: fields.title });
    onSaved?.();
    pop();
  };

  return (
    <Form
      navigationTitle={isBuiltIn ? `Edit ${initial?.title}` : initial?.id ? "Edit AI Command" : "Create AI Command"}
      isLoading={busy}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save Command" icon={Icon.Check} onSubmit={submit} />
          {isBuiltIn && initial?.edited && (
            <Action
              title="Reset to Default"
              icon={Icon.ArrowCounterClockwise}
              style={Action.Style.Destructive}
              onAction={async () => {
                const ok = await confirmAlert({
                  title: `Reset “${findBuiltIn(initial.id)?.title}”?`,
                  message: "Your changes to this built-in command will be removed.",
                  primaryAction: { title: "Reset", style: Alert.ActionStyle.Destructive },
                });
                if (!ok) return;
                await resetOverride(initial.id);
                await showToast({ style: Toast.Style.Success, title: "Command reset" });
                onSaved?.();
                pop();
              }}
            />
          )}
        </ActionPanel>
      }
    >
      {isBuiltIn && (
        <Form.Description
          text={
            initial?.edited
              ? "You've edited this built-in command. ⌘K → Reset to Default restores the original."
              : "Changes apply everywhere this command runs, including its hotkey."
          }
        />
      )}
      <Form.TextField id="title" title="Name" placeholder="Turn into Tweet" defaultValue={initial?.title} autoFocus />
      <Form.TextArea
        id="prompt"
        title="Prompt"
        placeholder={"Rewrite this as a punchy tweet under 280 characters.\n\n{selection}"}
        defaultValue={initial?.prompt ?? "\n\n{selection}"}
        error={errors.prompt}
        onChange={() => setErrors((e) => ({ ...e, prompt: undefined }))}
      />
      <Form.Description
        title="Placeholders"
        text={
          '{selection} {clipboard} {browser-tab} {argument name="tone"} {date} {time} {day}. Add | raw to skip the quotes around inserted text.'
        }
      />
      <Form.Dropdown id="output" title="Output" defaultValue={initial?.output ?? "answer"}>
        <Form.Dropdown.Item value="answer" title="Show answer" icon={Icon.Text} />
        <Form.Dropdown.Item value="replace" title="Replace selection (↵ pastes the result)" icon={Icon.Replace} />
      </Form.Dropdown>
      <Form.Separator />
      <Form.Dropdown id="model" title="Model" value={model} onChange={setModel}>
        <Form.Dropdown.Section>
          <Form.Dropdown.Item value="default" title={`Default (${modelTitle(settings.command)})`} icon={Icon.Gear} />
        </Form.Dropdown.Section>
        <Form.Dropdown.Section title="Models">
          {options.map((m) => (
            <Form.Dropdown.Item key={m.id} value={m.id} title={m.hint ? `${m.title} — ${m.hint}` : m.title} />
          ))}
        </Form.Dropdown.Section>
        <Form.Dropdown.Section>
          <Form.Dropdown.Item value={OTHER} title="Other model ID…" icon={Icon.Plus} />
        </Form.Dropdown.Section>
      </Form.Dropdown>
      {model === OTHER && (
        <Form.TextField
          id="customModel"
          title="Model ID"
          placeholder="claude-sonnet-4-5, opusplan, sonnet[1m]…"
          info="Tested with a one-word request when you save, then added to your models."
          error={errors.customModel}
          onChange={() => setErrors((e) => ({ ...e, customModel: undefined }))}
        />
      )}
      <Form.Dropdown id="effort" title="Reasoning Effort" defaultValue={initial?.effort ?? "inherit"}>
        <Form.Dropdown.Item value="inherit" title={`Default (${effortTitle(p.commandEffort)})`} icon={Icon.Gear} />
        {EFFORTS.map((e) => (
          <Form.Dropdown.Item key={e.value} value={e.value} title={e.title} />
        ))}
      </Form.Dropdown>
    </Form>
  );
}
