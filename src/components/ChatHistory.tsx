import { Action, ActionPanel, Alert, confirmAlert, Icon, Keyboard, List, showToast, Toast } from "@raycast/api";
import { useEffect, useState } from "react";
import { modelTitle } from "../lib/prefs";
import { Chat, clearChats, deleteChat, loadChats } from "../lib/store";
import { continueInClaudeCode } from "../lib/terminal";
import { quote, safeMarkdown } from "../lib/format";
import ChatView from "./ChatView";

function transcript(chat: Chat): string {
  return chat.turns
    .map((t) => `${quote(t.label, 600)}\n\n${t.answer || (t.error ? `_${t.error}_` : "")}`)
    .join("\n\n---\n\n");
}

function when(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString())
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function section(ts: number): string {
  const day = 86_400_000;
  const age = Date.now() - ts;
  if (new Date(ts).toDateString() === new Date().toDateString()) return "Today";
  if (age < 2 * day) return "Yesterday";
  if (age < 7 * day) return "Previous 7 Days";
  if (age < 30 * day) return "Previous 30 Days";
  return "Older";
}

export default function ChatHistory() {
  const [chats, setChats] = useState<Chat[]>();
  const [search, setSearch] = useState("");

  const reload = () => void loadChats().then(setChats);
  useEffect(reload, []);

  const q = search.trim().toLowerCase();
  const filtered = (chats ?? []).filter(
    (c) =>
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.turns.some((t) => t.prompt.toLowerCase().includes(q) || t.answer.toLowerCase().includes(q)),
  );
  const groups = new Map<string, Chat[]>();
  for (const c of filtered) {
    const key = section(c.updatedAt);
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }

  return (
    <List
      isLoading={chats === undefined}
      isShowingDetail={filtered.length > 0}
      filtering={false}
      searchText={search}
      onSearchTextChange={setSearch}
      searchBarPlaceholder="Search chats…"
      navigationTitle="Chat History"
    >
      <List.EmptyView
        icon={Icon.Clock}
        title={q ? "No matching chats" : "No chats yet"}
        description="Conversations from Ask Claude and AI commands show up here."
      />
      {[...groups.entries()].map(([name, items]) => (
        <List.Section key={name} title={name}>
          {items.map((chat) => (
            <List.Item
              key={chat.id}
              id={chat.id}
              title={chat.title}
              icon={chat.commandId ? Icon.Wand : Icon.Bubble}
              accessories={[{ text: when(chat.updatedAt) }]}
              detail={
                <List.Item.Detail
                  markdown={safeMarkdown(transcript(chat))}
                  metadata={
                    <List.Item.Detail.Metadata>
                      <List.Item.Detail.Metadata.Label title="Messages" text={String(chat.turns.length)} />
                      <List.Item.Detail.Metadata.Label
                        title="Model"
                        text={modelTitle(chat.turns.at(-1)?.model ?? chat.model)}
                      />
                    </List.Item.Detail.Metadata>
                  }
                />
              }
              actions={
                <ActionPanel>
                  <Action.Push
                    title="Open Chat"
                    icon={Icon.Bubble}
                    target={<ChatView initialChat={chat} />}
                    onPop={reload}
                  />
                  <Action.CopyToClipboard title="Copy Last Answer" content={chat.turns.at(-1)?.answer ?? ""} />
                  {chat.sessionId && (
                    <Action
                      title="Continue in Claude Code"
                      icon={Icon.Terminal}
                      shortcut={{ modifiers: ["cmd", "shift"], key: "t" }}
                      onAction={() => void continueInClaudeCode(chat.sessionId!)}
                    />
                  )}
                  <ActionPanel.Section>
                    <Action
                      title="Delete Chat"
                      icon={Icon.Trash}
                      style={Action.Style.Destructive}
                      shortcut={Keyboard.Shortcut.Common.Remove}
                      onAction={async () => {
                        await deleteChat(chat.id);
                        reload();
                        await showToast({ style: Toast.Style.Success, title: "Chat deleted" });
                      }}
                    />
                    <Action
                      title="Delete All Chats"
                      icon={Icon.Trash}
                      style={Action.Style.Destructive}
                      shortcut={Keyboard.Shortcut.Common.RemoveAll}
                      onAction={async () => {
                        const ok = await confirmAlert({
                          title: "Delete all chats?",
                          message: "This removes the chat history from Raycast. It can't be undone.",
                          primaryAction: { title: "Delete All", style: Alert.ActionStyle.Destructive },
                        });
                        if (!ok) return;
                        await clearChats();
                        reload();
                      }}
                    />
                  </ActionPanel.Section>
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
