import { LaunchProps, List } from "@raycast/api";
import { useEffect, useState } from "react";
import ChatView from "./components/ChatView";
import { prefs } from "./lib/prefs";
import { Chat, loadChats } from "./lib/store";

interface AskContext {
  prompt?: string;
  imagePath?: string;
  chatId?: string;
}

const TIMEOUTS: Record<string, number> = { never: 0, "5m": 5 * 60_000, "15m": 15 * 60_000, "1h": 60 * 60_000 };

export default function Command(props: LaunchProps<{ arguments: Arguments.Ask; launchContext?: AskContext }>) {
  const ctx = props.launchContext;
  const initialPrompt = ctx?.prompt ?? props.arguments?.prompt ?? props.fallbackText;
  const timeout = TIMEOUTS[prefs().continueChatWithin ?? "never"] ?? 0;
  const [chat, setChat] = useState<Chat | null | undefined>(timeout || ctx?.chatId ? undefined : null);

  useEffect(() => {
    if (chat !== undefined) return;
    void loadChats().then((chats) => {
      const byId = ctx?.chatId ? chats.find((c) => c.id === ctx.chatId) : undefined;
      // Like Raycast Quick AI: keep talking in the last chat if it was used recently.
      const recent = chats.find((c) => !c.commandId && Date.now() - c.updatedAt < timeout);
      setChat(byId ?? (ctx?.imagePath ? null : recent) ?? null);
    });
  }, []);

  if (chat === undefined) return <List isLoading searchBarPlaceholder="Ask Claude…" />;
  return <ChatView initialChat={chat ?? undefined} initialPrompt={initialPrompt} initialImagePath={ctx?.imagePath} />;
}
