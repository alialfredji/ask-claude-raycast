import { Action, ActionPanel, Color, Icon, Keyboard, List, showToast, Toast } from "@raycast/api";
import { AddModelForm, testModel } from "./components/ModelPieces";
import {
  DefaultSlot,
  SLOT_TITLES,
  allModels,
  modelTitle,
  removeCustomModel,
  setDefaultModel,
  useModelSettings,
} from "./lib/models";

const SLOTS: DefaultSlot[] = ["chat", "command", "quickFix"];

/** Pick default models for chat, AI commands and Quick Fix, and add any model ID. */
export default function ModelsView() {
  const { settings, loaded, reload, setSettings } = useModelSettings();
  const models = allModels(settings);

  const addAction = (
    <Action.Push
      title="Add Model…"
      icon={Icon.PlusCircle}
      shortcut={Keyboard.Shortcut.Common.New}
      target={<AddModelForm onAdded={reload} />}
    />
  );

  return (
    <List isLoading={!loaded} navigationTitle="Models" searchBarPlaceholder="Search models…" isShowingDetail={false}>
      <List.Section
        title="Defaults"
        subtitle={SLOTS.map((s) => `${SLOT_TITLES[s]}: ${modelTitle(settings[s])}`).join(" · ")}
      >
        {models.map((m) => {
          const slots = SLOTS.filter((s) => settings[s] === m.id);
          return (
            <List.Item
              key={m.id}
              title={m.title}
              subtitle={m.hint}
              icon={m.custom ? Icon.ComputerChip : { source: "icon.png" }}
              accessories={[
                ...slots.map((s) => ({ tag: { value: SLOT_TITLES[s], color: Color.Green }, tooltip: "Default for" })),
                ...(m.custom ? [{ text: m.id }] : []),
              ]}
              actions={
                <ActionPanel>
                  <ActionPanel.Section title="Use as Default For">
                    {SLOTS.map((s) => (
                      <Action
                        key={s}
                        title={`Default for ${SLOT_TITLES[s]}`}
                        icon={settings[s] === m.id ? Icon.CheckCircle : Icon.Circle}
                        onAction={async () => {
                          setSettings(await setDefaultModel(s, m.id));
                          await showToast({
                            style: Toast.Style.Success,
                            title: `${SLOT_TITLES[s]} now uses ${m.title}`,
                          });
                        }}
                      />
                    ))}
                    <Action
                      title="Default for Everything"
                      icon={Icon.Star}
                      onAction={async () => {
                        for (const s of SLOTS) await setDefaultModel(s, m.id);
                        reload();
                        await showToast({ style: Toast.Style.Success, title: `Everything now uses ${m.title}` });
                      }}
                    />
                  </ActionPanel.Section>
                  <ActionPanel.Section>
                    <Action
                      title="Test Model"
                      icon={Icon.Bolt}
                      shortcut={{ modifiers: ["cmd"], key: "t" }}
                      onAction={async () => {
                        const toast = await showToast({ style: Toast.Style.Animated, title: `Testing ${m.title}…` });
                        const r = await testModel(m.id);
                        toast.style = r.ok ? Toast.Style.Success : Toast.Style.Failure;
                        toast.title = r.ok ? `${m.title} works` : `${m.title} failed`;
                        toast.message = r.message;
                      }}
                    />
                    {addAction}
                    {m.custom && (
                      <Action
                        title="Remove Model"
                        icon={Icon.Trash}
                        style={Action.Style.Destructive}
                        shortcut={Keyboard.Shortcut.Common.Remove}
                        onAction={async () => {
                          setSettings(await removeCustomModel(m.id));
                          await showToast({ style: Toast.Style.Success, title: "Model removed" });
                        }}
                      />
                    )}
                    <Action.CopyToClipboard title="Copy Model ID" content={m.id} />
                  </ActionPanel.Section>
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>
      <List.Section title="Add">
        <List.Item
          title="Add Model…"
          subtitle="Any ID claude --model accepts, e.g. claude-sonnet-4-5 or sonnet[1m]"
          icon={Icon.PlusCircle}
          actions={<ActionPanel>{addAction}</ActionPanel>}
        />
      </List.Section>
    </List>
  );
}
