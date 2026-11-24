import {
  Action,
  ActionPanel,
  Form,
  Icon,
  Keyboard,
  LaunchProps,
  List,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { createDeeplink } from "@raycast/utils";
import { useEffect, useRef, useState } from "react";
import RunCommand, { ArgumentsForm } from "./components/RunCommand";
import { Captured, argumentNames, captureSelection, usesSelection } from "./lib/placeholders";
import { MODELS, prefs } from "./lib/prefs";
import { AICommand, BUILT_IN_COMMANDS, OutputMode } from "./lib/prompts";
import { deleteCustomCommand, loadCustomCommands, newId, saveCustomCommand } from "./lib/store";

interface Ctx {
  commandId?: string;
}

function runTarget(command: AICommand, captured?: Captured) {
  return argumentNames(command.prompt).length ? (
    <ArgumentsForm command={command} captured={captured} />
  ) : (
    <RunCommand command={command} captured={captured} />
  );
}

function CommandForm({ initial, onSaved }: { initial?: AICommand; onSaved: () => void }) {
  const { pop } = useNavigation();
  const [promptError, setPromptError] = useState<string>();
  return (
    <Form
      navigationTitle={initial?.id ? "Edit AI Command" : "Create AI Command"}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Save Command"
            icon={Icon.Check}
            onSubmit={async (v: { title: string; prompt: string; output: OutputMode; model: string }) => {
              if (!v.prompt.trim()) {
                setPromptError("Write a prompt");
                return;
              }
              await saveCustomCommand({
                id: initial?.id && !initial.builtIn ? initial.id : newId(),
                title: v.title.trim() || "Untitled Command",
                prompt: v.prompt,
                output: v.output,
                model: v.model === "default" ? undefined : v.model,
                icon: initial?.icon ?? Icon.Stars,
              });
              await showToast({ style: Toast.Style.Success, title: "Command saved" });
              onSaved();
              pop();
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextField id="title" title="Name" placeholder="Turn into Tweet" defaultValue={initial?.title} autoFocus />
      <Form.TextArea
        id="prompt"
        title="Prompt"
        placeholder={"Rewrite this as a punchy tweet under 280 characters.\n\n{selection}"}
        defaultValue={initial?.prompt ?? "\n\n{selection}"}
        error={promptError}
        onChange={() => setPromptError(undefined)}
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
      <Form.Dropdown id="model" title="Model" defaultValue={initial?.model ?? "default"}>
        <Form.Dropdown.Item value="default" title={`Default (${prefs().commandModel})`} />
        {MODELS.map((m) => (
          <Form.Dropdown.Item key={m.value} value={m.value} title={`${m.title} — ${m.hint}`} />
        ))}
      </Form.Dropdown>
    </Form>
  );
}

export default function Command(props: LaunchProps<{ launchContext?: Ctx }>) {
  const [custom, setCustom] = useState<AICommand[]>();
  const captured = useRef<Promise<Captured> | undefined>(undefined);
  const reload = () => void loadCustomCommands().then(setCustom);

  useEffect(() => {
    // Read the selection right away, while the source app still has focus.
    captured.current = captureSelection(prefs().clipboardFallback);
    reload();
  }, []);

  const [resolved, setResolved] = useState<Captured>();
  useEffect(() => {
    void captured.current?.then(setResolved);
  }, []);

  const ctxId = props.launchContext?.commandId;
  if (ctxId) {
    if (!custom) return <List isLoading />;
    const cmd = [...BUILT_IN_COMMANDS, ...custom].find((c) => c.id === ctxId);
    if (cmd) return runTarget(cmd);
  }

  const item = (cmd: AICommand) => {
    const deeplink = createDeeplink({ command: "ai-commands", context: { commandId: cmd.id } });
    return (
      <List.Item
        key={cmd.id}
        title={cmd.title}
        icon={cmd.icon ?? Icon.Stars}
        subtitle={cmd.output === "replace" ? "Replaces selection" : undefined}
        keywords={[cmd.prompt.slice(0, 80)]}
        accessories={[
          ...(usesSelection(cmd.prompt) ? [{ icon: Icon.TextCursor, tooltip: "Uses selected text" }] : []),
          ...(cmd.model ? [{ tag: cmd.model }] : []),
        ]}
        actions={
          <ActionPanel>
            <Action.Push title="Run Command" icon={Icon.Play} target={runTarget(cmd, resolved)} />
            <Action.CreateQuicklink
              title="Create Quicklink (for a Hotkey)"
              quicklink={{ name: `Claude: ${cmd.title}`, link: deeplink }}
              shortcut={{ modifiers: ["cmd", "shift"], key: "l" }}
            />
            <ActionPanel.Section>
              {!cmd.builtIn && (
                <Action.Push
                  title="Edit Command"
                  icon={Icon.Pencil}
                  shortcut={Keyboard.Shortcut.Common.Edit}
                  target={<CommandForm initial={cmd} onSaved={reload} />}
                />
              )}
              <Action.Push
                title={cmd.builtIn ? "Duplicate and Edit" : "Duplicate Command"}
                icon={Icon.CopyClipboard}
                shortcut={Keyboard.Shortcut.Common.Duplicate}
                target={
                  <CommandForm
                    initial={{ ...cmd, id: "", builtIn: false, title: `${cmd.title} Copy` }}
                    onSaved={reload}
                  />
                }
              />
              <Action.Push
                title="Create AI Command"
                icon={Icon.PlusCircle}
                shortcut={Keyboard.Shortcut.Common.New}
                target={<CommandForm onSaved={reload} />}
              />
              <Action.CopyToClipboard
                title="Copy Prompt"
                content={cmd.prompt}
                shortcut={Keyboard.Shortcut.Common.Copy}
              />
              {!cmd.builtIn && (
                <Action
                  title="Delete Command"
                  icon={Icon.Trash}
                  style={Action.Style.Destructive}
                  shortcut={Keyboard.Shortcut.Common.Remove}
                  onAction={async () => {
                    await deleteCustomCommand(cmd.id);
                    reload();
                  }}
                />
              )}
            </ActionPanel.Section>
          </ActionPanel>
        }
      />
    );
  };

  return (
    <List isLoading={!custom} searchBarPlaceholder="Search AI commands…" navigationTitle="Claude AI Commands">
      <List.Section title="My Commands">
        {(custom ?? []).map(item)}
        <List.Item
          title="Create AI Command"
          icon={Icon.PlusCircle}
          actions={
            <ActionPanel>
              <Action.Push title="Create AI Command" icon={Icon.PlusCircle} target={<CommandForm onSaved={reload} />} />
            </ActionPanel>
          }
        />
      </List.Section>
      <List.Section title="Built-in">{BUILT_IN_COMMANDS.map((c) => item({ ...c, builtIn: true }))}</List.Section>
    </List>
  );
}
