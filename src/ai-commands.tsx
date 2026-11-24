import { Action, ActionPanel, Alert, Color, confirmAlert, Icon, Keyboard, LaunchProps, List } from "@raycast/api";
import { createDeeplink } from "@raycast/utils";
import { useEffect, useState } from "react";
import CommandForm from "./components/CommandForm";
import RunCommand, { ArgumentsForm } from "./components/RunCommand";
import ModelsView from "./models";
import { effortTitle, loadModelSettings, modelTitle } from "./lib/models";
import { Captured, argumentNames, captureSelection, usesSelection } from "./lib/placeholders";
import { prefs } from "./lib/prefs";
import { AICommand } from "./lib/prompts";
import { deleteCustomCommand, loadBuiltIns, loadCustomCommands, resetOverride } from "./lib/store";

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

export default function Command(props: LaunchProps<{ launchContext?: Ctx }>) {
  const [builtIns, setBuiltIns] = useState<AICommand[]>();
  const [custom, setCustom] = useState<AICommand[]>();
  const [captured, setCaptured] = useState<Captured>();

  const reload = () => {
    void Promise.all([loadBuiltIns(), loadCustomCommands(), loadModelSettings()]).then(([b, c]) => {
      setBuiltIns(b);
      setCustom(c);
    });
  };

  useEffect(() => {
    // Read the selection right away, while the source app still has focus.
    void captureSelection(prefs().clipboardFallback).then(setCaptured);
    reload();
  }, []);

  const loading = !builtIns || !custom;
  const ctxId = props.launchContext?.commandId;
  if (ctxId) {
    if (loading) return <List isLoading />;
    const cmd = [...builtIns, ...custom].find((c) => c.id === ctxId);
    if (cmd) return runTarget(cmd);
  }

  const item = (cmd: AICommand) => {
    const deeplink = createDeeplink({ command: "ai-commands", context: { commandId: cmd.id } });
    const accessories: List.Item.Accessory[] = [];
    if (cmd.edited) accessories.push({ tag: { value: "Edited", color: Color.Orange } });
    if (cmd.model) accessories.push({ tag: modelTitle(cmd.model), tooltip: "Model" });
    if (cmd.effort) accessories.push({ tag: effortTitle(cmd.effort), tooltip: "Reasoning effort" });
    if (usesSelection(cmd.prompt)) accessories.push({ icon: Icon.TextCursor, tooltip: "Uses selected text" });
    return (
      <List.Item
        key={cmd.id}
        title={cmd.title}
        icon={cmd.icon ?? Icon.Stars}
        subtitle={cmd.output === "replace" ? "Replaces selection" : undefined}
        keywords={[cmd.prompt.slice(0, 80)]}
        accessories={accessories}
        actions={
          <ActionPanel>
            <Action.Push title="Run Command" icon={Icon.Play} target={runTarget(cmd, captured)} />
            <Action.Push
              title="Edit Command"
              icon={Icon.Pencil}
              shortcut={Keyboard.Shortcut.Common.Edit}
              target={<CommandForm initial={cmd} onSaved={reload} />}
            />
            <Action.CreateQuicklink
              title="Create Quicklink (for a Hotkey)"
              quicklink={{ name: `Claude: ${cmd.title}`, link: deeplink }}
              shortcut={{ modifiers: ["cmd", "shift"], key: "l" }}
            />
            <ActionPanel.Section>
              <Action.Push
                title="Duplicate Command"
                icon={Icon.CopyClipboard}
                shortcut={Keyboard.Shortcut.Common.Duplicate}
                target={
                  <CommandForm
                    initial={{ ...cmd, id: "", builtIn: false, edited: false, title: `${cmd.title} Copy` }}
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
              <Action.Push
                title="Manage Models"
                icon={Icon.ComputerChip}
                shortcut={{ modifiers: ["cmd", "shift"], key: "m" }}
                target={<ModelsView />}
                onPop={reload}
              />
              <Action.CopyToClipboard
                title="Copy Prompt"
                content={cmd.prompt}
                shortcut={Keyboard.Shortcut.Common.Copy}
              />
              {cmd.builtIn && cmd.edited && (
                <Action
                  title="Reset to Default"
                  icon={Icon.ArrowCounterClockwise}
                  shortcut={Keyboard.Shortcut.Common.Refresh}
                  onAction={async () => {
                    await resetOverride(cmd.id);
                    reload();
                  }}
                />
              )}
              {!cmd.builtIn && (
                <Action
                  title="Delete Command"
                  icon={Icon.Trash}
                  style={Action.Style.Destructive}
                  shortcut={Keyboard.Shortcut.Common.Remove}
                  onAction={async () => {
                    const ok = await confirmAlert({
                      title: `Delete “${cmd.title}”?`,
                      primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
                    });
                    if (!ok) return;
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
    <List isLoading={loading} searchBarPlaceholder="Search AI commands…" navigationTitle="Claude AI Commands">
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
      <List.Section title="Built-in" subtitle="⌘E to edit">
        {(builtIns ?? []).map(item)}
      </List.Section>
    </List>
  );
}
