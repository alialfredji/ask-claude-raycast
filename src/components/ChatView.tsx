import {
  Action,
  ActionPanel,
  Clipboard,
  closeMainWindow,
  Color,
  Icon,
  Keyboard,
  List,
  showHUD,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { useChat } from "../hooks/useChat";
import { firstCodeBlock, quote, safeMarkdown, seconds, usageLine } from "../lib/format";
import { ModelSettings, cachedModelSettings, modelOptions, modelTitle, useModelSettings } from "../lib/models";
import { prefs } from "../lib/prefs";
import { chatSystemPrompt } from "../lib/prompts";
import { Chat, Turn, loadUsage, newChat } from "../lib/store";
import { continueInClaudeCode } from "../lib/terminal";
import type { UsageInfo } from "../lib/claude";
import ChatHistory from "./ChatHistory";
import { AddModelForm, EffortSubmenu, RegenerateWithSubmenu } from "./ModelPieces";

export function freshChat(settings: ModelSettings = cachedModelSettings()): Chat {
  const p = prefs();
  return newChat({
    model: settings.chat,
    systemPrompt: chatSystemPrompt(p.customInstructions),
    webSearch: p.webSearchDefault,
  });
}

interface Props {
  initialChat?: Chat;
  /** Sent automatically when the view opens (command argument, fallback text, handoff). */
  initialPrompt?: string;
  /** Screenshot attached to the next message. */
  initialImagePath?: string;
}

function turnMarkdown(turn: Turn, streaming: boolean, activity?: string): string {
  const parts: string[] = [quote(turn.label)];
  // Our own screenshot thumbnail is added after sanitising the untrusted text below.
  const image = turn.imagePath
    ? `![Screenshot](${encodeURI(`file://${turn.imagePath}`)}?raycast-height=160)`
    : undefined;
  if (turn.answer) parts.push(turn.answer);
  const status = activity ?? (turn.answer ? undefined : "Thinking…");
  if (streaming && status) parts.push(`_${status}_`);
  if (turn.error && turn.error !== "Stopped") parts.push(`**Error:** ${turn.error}`);
  if (turn.error === "Stopped") parts.push("_Stopped_");
  if (!streaming && !turn.error) {
    const meta = [modelTitle(turn.model), seconds(turn.durationMs), turn.webSearch ? "Web" : ""].filter(Boolean);
    parts.push(`---\n\n\`${meta.join(", ")}\``);
  }
  const [first, ...rest] = parts.filter(Boolean).map(safeMarkdown);
  return [first, image, ...rest].filter(Boolean).join("\n\n");
}

function conversationText(chat: Chat): string {
  return chat.turns.map((t) => `## ${t.label}\n\n${t.answer}`).join("\n\n");
}

export default function ChatView({ initialChat, initialPrompt, initialImagePath }: Props) {
  const p = prefs();
  const c = useChat(initialChat ?? freshChat());
  const models = useModelSettings();
  const options = modelOptions(c.chat.model, models.settings);
  const effort = c.chat.effort ?? p.chatEffort;
  const { chat, streamingTurnId, activity, isStreaming } = c;
  const [text, setTextState] = useState("");
  const textRef = useRef("");
  const setText = (value: string) => {
    textRef.current = value;
    setTextState(value);
  };
  const [image, setImage] = useState<string | undefined>(initialImagePath);
  const [selectedId, setSelectedId] = useState<string>();
  const [usage, setUsage] = useState<UsageInfo>();
  const { push } = useNavigation();
  const started = useRef(false);

  useEffect(() => {
    void loadUsage().then(setUsage);
  }, [chat.updatedAt]);

  const send = (raw: string) => {
    const prompt = raw.trim();
    if (!prompt) return;
    c.send({ label: prompt, prompt, imagePath: image });
    setImage(undefined);
    setText("");
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (initialPrompt?.trim()) send(initialPrompt);
  }, []);

  // Keep the newest turn selected while it streams.
  const lastId = chat.turns[chat.turns.length - 1]?.id;
  useEffect(() => {
    if (lastId) setSelectedId(lastId);
  }, [lastId]);

  const turns = [...chat.turns].reverse();
  const lastTurn = chat.turns[chat.turns.length - 1];

  const newChatAction = (
    <Action
      title="New Chat"
      icon={Icon.PlusCircle}
      shortcut={Keyboard.Shortcut.Common.New}
      onAction={() => {
        c.replaceChat({
          ...freshChat(models.settings),
          model: chat.model,
          effort: chat.effort,
          webSearch: chat.webSearch,
        });
        setText("");
        setImage(undefined);
      }}
    />
  );

  const settingsSection = (
    <ActionPanel.Section>
      <Action
        title={chat.webSearch ? "Turn off Web Search" : "Turn on Web Search"}
        icon={Icon.Globe}
        shortcut={{ modifiers: ["cmd", "shift"], key: "w" }}
        onAction={() => {
          c.setWebSearch(!chat.webSearch);
          void showToast({ style: Toast.Style.Success, title: chat.webSearch ? "Web search off" : "Web search on" });
        }}
      />
      <EffortSubmenu value={effort} onPick={c.setEffort} />
      <Action.Push
        title="Add Model…"
        icon={Icon.PlusTopRightSquare}
        shortcut={{ modifiers: ["cmd", "shift"], key: "m" }}
        target={
          <AddModelForm
            onAdded={(id) => {
              models.reload();
              c.setModel(id);
            }}
          />
        }
      />
      {image && (
        <Action
          title="Remove Screenshot"
          icon={Icon.XMarkCircle}
          shortcut={Keyboard.Shortcut.Common.Remove}
          onAction={() => setImage(undefined)}
        />
      )}
      {newChatAction}
      <Action
        title="Open Chat History"
        icon={Icon.Clock}
        shortcut={Keyboard.Shortcut.Common.ToggleQuickLook}
        onAction={() => push(<ChatHistory />)}
      />
      {chat.sessionId && (
        <Action
          title="Continue in Claude Code"
          icon={Icon.Terminal}
          shortcut={{ modifiers: ["cmd", "shift"], key: "t" }}
          onAction={() => void continueInClaudeCode(chat.sessionId!)}
        />
      )}
    </ActionPanel.Section>
  );

  // Always first in every panel, so ↵ always asks Claude (never toggles a setting).
  // Reads the ref, not `text`, so ↵ right after typing sends what was typed.
  const sendAction = (
    <Action
      title={chat.turns.length ? "Send Follow-Up" : "Ask Claude"}
      icon={Icon.ArrowRight}
      onAction={() => {
        if (!textRef.current.trim()) {
          void showToast({ style: Toast.Style.Failure, title: "Type a question first" });
          return;
        }
        send(textRef.current);
      }}
    />
  );

  const stopAction = isStreaming ? (
    <Action title="Stop" icon={Icon.Stop} shortcut={Keyboard.Shortcut.Common.Pin} onAction={c.stop} />
  ) : undefined;

  function turnActions(turn: Turn) {
    const done = turn.id !== streamingTurnId;
    const code = firstCodeBlock(turn.answer);
    const paste = <Action.Paste key="paste" title="Paste Answer" content={turn.answer} />;
    const copy = <Action.CopyToClipboard key="copy" title="Copy Answer" content={turn.answer} />;
    const isLast = turn.id === lastTurn?.id;
    const hasAnswer = done && !!turn.answer;
    const copyFirst = p.primaryAction === "copy";
    // ↵ sends when the box has text, otherwise runs the answer's primary action.
    // Branches on the live ref, so a stale panel can't misfire.
    const primary = (
      <Action
        title={text.trim() || !hasAnswer ? "Send Follow-Up" : copyFirst ? "Copy Answer" : "Paste Answer"}
        icon={text.trim() || !hasAnswer ? Icon.ArrowRight : copyFirst ? Icon.Clipboard : Icon.Document}
        onAction={async () => {
          if (textRef.current.trim()) return send(textRef.current);
          if (!hasAnswer) {
            await showToast({ style: Toast.Style.Failure, title: "Type a question first" });
            return;
          }
          if (copyFirst) {
            await Clipboard.copy(turn.answer);
            await showHUD("Copied to Clipboard");
          } else {
            await closeMainWindow();
            await Clipboard.paste(turn.answer);
          }
        }}
      />
    );
    // With text in the box both answer actions stay below Send; otherwise only the other one (⌘↵).
    const answerActions = !hasAnswer
      ? null
      : text.trim()
        ? copyFirst
          ? [copy, paste]
          : [paste, copy]
        : copyFirst
          ? paste
          : copy;
    return (
      <ActionPanel>
        <ActionPanel.Section>
          {primary}
          {stopAction}
          {answerActions}
        </ActionPanel.Section>
        <ActionPanel.Section>
          {isLast && (
            <Action
              title="Regenerate"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={() => c.regenerate()}
            />
          )}
          {isLast && <RegenerateWithSubmenu models={options} onPick={(id) => c.regenerate(id)} />}
          {code && (
            <Action.CopyToClipboard
              title="Copy Code Block"
              content={code}
              shortcut={Keyboard.Shortcut.Common.CopyName}
            />
          )}
          <Action.CopyToClipboard
            title="Copy Conversation"
            content={conversationText(chat)}
            shortcut={Keyboard.Shortcut.Common.Copy}
          />
          <Action
            title="Edit Question"
            icon={Icon.Pencil}
            shortcut={Keyboard.Shortcut.Common.Edit}
            onAction={() => setText(turn.prompt)}
          />
        </ActionPanel.Section>
        {settingsSection}
      </ActionPanel>
    );
  }

  const placeholder = image
    ? "Ask about the screenshot…"
    : chat.turns.length
      ? "Ask a follow-up…"
      : chat.webSearch
        ? "Ask Claude (web search on)…"
        : "Ask Claude…";

  const plan = usageLine(usage);

  return (
    <List
      isShowingDetail={chat.turns.length > 0}
      isLoading={isStreaming}
      filtering={false}
      searchText={text}
      onSearchTextChange={setText}
      searchBarPlaceholder={placeholder}
      navigationTitle={chat.turns.length ? chat.title : "Ask Claude"}
      selectedItemId={selectedId}
      onSelectionChange={(id) => id && setSelectedId(id)}
      searchBarAccessory={
        <List.Dropdown tooltip="Model" value={chat.model} onChange={(v) => c.setModel(v)}>
          <List.Dropdown.Section title="Models">
            {options
              .filter((m) => !m.custom)
              .map((m) => (
                <List.Dropdown.Item key={m.id} title={m.title} value={m.id} />
              ))}
          </List.Dropdown.Section>
          {options.some((m) => m.custom) && (
            <List.Dropdown.Section title="Your Models">
              {options
                .filter((m) => m.custom)
                .map((m) => (
                  <List.Dropdown.Item key={m.id} title={m.title} value={m.id} />
                ))}
            </List.Dropdown.Section>
          )}
        </List.Dropdown>
      }
    >
      {chat.turns.length === 0 ? (
        <List.EmptyView
          icon={image ? Icon.Image : { source: "icon.png" }}
          title={image ? "Screenshot attached" : "Ask Claude anything"}
          description={[
            image ? "Type a question about it and press ↵" : "Type a question and press ↵",
            plan ? `Usage: ${plan}` : "",
          ]
            .filter(Boolean)
            .join("\n")}
          actions={
            <ActionPanel>
              {sendAction}
              {settingsSection}
            </ActionPanel>
          }
        />
      ) : (
        turns.map((turn) => {
          const streaming = turn.id === streamingTurnId;
          return (
            <List.Item
              key={turn.id}
              id={turn.id}
              title={turn.label.split("\n")[0]}
              icon={
                streaming
                  ? { source: Icon.CircleProgress50, tintColor: Color.Orange }
                  : turn.error && turn.error !== "Stopped"
                    ? { source: Icon.ExclamationMark, tintColor: Color.Red }
                    : turn.imagePath
                      ? Icon.Image
                      : Icon.Bubble
              }
              detail={<List.Item.Detail markdown={turnMarkdown(turn, streaming, streaming ? activity : undefined)} />}
              actions={turnActions(turn)}
            />
          );
        })
      )}
    </List>
  );
}
