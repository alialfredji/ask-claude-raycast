import { environment, LaunchProps, List } from "@raycast/api";
import { join, resolve } from "node:path";
import { useEffect, useState } from "react";
import ChatView from "./components/ChatView";
import { prefs } from "./lib/prefs";
import { Chat, loadChats } from "./lib/store";
import { loadModelSettings } from "./lib/models";

interface AskContext {
  prompt?: string;
  imagePath?: string;
  chatId?: string;
}

const TIMEOUTS: Record<string, number> = { never: 0, "5m": 5 * 60_000, "15m": 15 * 60_000, "1h": 60 * 60_000 };

/** Only accept screenshots this extension captured itself. */
function safeImagePath(path?: string): string | undefined {
  if (!path) return undefined;
  const dir = join(environment.supportPath, "screenshots") + "/";
  const full = resolve(path);
  return full.startsWith(dir) && full.endsWith(".png") ? full : undefined;
}

export default function Command(props: LaunchProps<{ arguments: Arguments.Ask; launchContext?: AskContext }>) {
  const ctx = props.launchContext
    ? { ...props.launchContext, imagePath: safeImagePath(props.launchContext.imagePath) }
    : undefined;
  // An unfilled optional argument is "", so take the first value with real text.
  const initialPrompt = [ctx?.prompt, props.arguments?.prompt, props.fallbackText].find((v) => v?.trim());
  const timeout = TIMEOUTS[prefs().continueChatWithin ?? "never"] ?? 0;
  const [chat, setChat] = useState<Chat | null | undefined>(undefined);

  useEffect(() => {
    if (chat !== undefined) return;
    void Promise.all([loadChats(), loadModelSettings()]).then(([chats]) => {
      const byId = ctx?.chatId ? chats.find((c) => c.id === ctx.chatId) : undefined;
      // Like Raycast Quick AI: keep talking in the last chat if it was used recently.
      const recent = chats.find((c) => !c.commandId && Date.now() - c.updatedAt < timeout);
      // A launch that carries context (screenshot, handoff) always starts its own chat.
      setChat(byId ?? (ctx ? null : recent) ?? null);
    });
  }, []);

  if (chat === undefined) return <List isLoading searchBarPlaceholder="Ask Claude…" />;
  return <ChatView initialChat={chat ?? undefined} initialPrompt={initialPrompt} initialImagePath={ctx?.imagePath} />;
}
