import { LocalStorage } from "@raycast/api";
import { randomUUID } from "node:crypto";
import type { Effort, UsageInfo } from "./claude";
import { BUILT_IN_COMMANDS, type AICommand } from "./prompts";

export interface Turn {
  id: string;
  /** What we show for the user's message (e.g. "Fix Spelling and Grammar" or the typed question). */
  label: string;
  /** The full prompt sent to Claude. */
  prompt: string;
  answer: string;
  model: string;
  createdAt: number;
  durationMs?: number;
  firstTokenMs?: number;
  error?: string;
  webSearch?: boolean;
  imagePath?: string;
  /** Claude Code session after this turn, and its last assistant message (for branching). */
  sessionId?: string;
  assistantUuid?: string;
}

export interface Chat {
  id: string;
  title: string;
  sessionId?: string;
  /** Model alias or ID used for the next message. */
  model: string;
  /** Reasoning effort; falls back to the preference for chats or commands. */
  effort?: Effort;
  systemPrompt: string;
  webSearch: boolean;
  /** Set for AI command results ("replace" commands paste back). */
  commandId?: string;
  createdAt: number;
  updatedAt: number;
  turns: Turn[];
}

const CHATS = "chats.v1";
const COMMANDS = "custom-commands.v1";
const USAGE = "usage.v1";
const OVERRIDES = "command-overrides.v1";
const MAX_CHATS = 300;

export function newId(): string {
  return randomUUID();
}

export function newChat(init: Pick<Chat, "model" | "systemPrompt" | "webSearch"> & Partial<Chat>): Chat {
  const now = Date.now();
  return { id: newId(), title: "New Chat", createdAt: now, updatedAt: now, turns: [], ...init };
}

async function readJSON<T>(key: string, fallback: T): Promise<T> {
  const raw = await LocalStorage.getItem<string>(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Serialize writes so concurrent saves never drop each other's changes.
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
}

export function loadChats(): Promise<Chat[]> {
  return readJSON<Chat[]>(CHATS, []).then((c) => c.sort((a, b) => b.updatedAt - a.updatedAt));
}

export function saveChat(chat: Chat): Promise<void> {
  if (chat.turns.length === 0) return Promise.resolve();
  return serial(async () => {
    const chats = await readJSON<Chat[]>(CHATS, []);
    const rest = chats.filter((c) => c.id !== chat.id);
    const next = [chat, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);
    await LocalStorage.setItem(CHATS, JSON.stringify(next));
  });
}

export function deleteChat(id: string): Promise<void> {
  return serial(async () => {
    const chats = await readJSON<Chat[]>(CHATS, []);
    await LocalStorage.setItem(CHATS, JSON.stringify(chats.filter((c) => c.id !== id)));
  });
}

export function clearChats(): Promise<void> {
  return serial(() => LocalStorage.removeItem(CHATS));
}

export function loadCustomCommands(): Promise<AICommand[]> {
  return readJSON<AICommand[]>(COMMANDS, []);
}

export function saveCustomCommand(cmd: AICommand): Promise<void> {
  return serial(async () => {
    const all = await readJSON<AICommand[]>(COMMANDS, []);
    const i = all.findIndex((c) => c.id === cmd.id);
    if (i >= 0) all[i] = cmd;
    else all.push(cmd);
    await LocalStorage.setItem(COMMANDS, JSON.stringify(all));
  });
}

export function deleteCustomCommand(id: string): Promise<void> {
  return serial(async () => {
    const all = await readJSON<AICommand[]>(COMMANDS, []);
    await LocalStorage.setItem(COMMANDS, JSON.stringify(all.filter((c) => c.id !== id)));
  });
}

export function saveUsage(usage: UsageInfo): Promise<void> {
  return LocalStorage.setItem(USAGE, JSON.stringify(usage));
}

export function loadUsage(): Promise<UsageInfo | undefined> {
  return readJSON<UsageInfo | undefined>(USAGE, undefined);
}

export function chatTitle(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 60 ? `${line.slice(0, 57)}…` : line || "New Chat";
}

// Built-in commands can be edited in place; edits are stored as overrides by command id.
type Override = Partial<Pick<AICommand, "title" | "prompt" | "output" | "model" | "effort">>;

export function loadOverrides(): Promise<Record<string, Override>> {
  return readJSON<Record<string, Override>>(OVERRIDES, {});
}

export function saveOverride(id: string, o: Override): Promise<void> {
  return serial(async () => {
    const all = await readJSON<Record<string, Override>>(OVERRIDES, {});
    all[id] = o;
    await LocalStorage.setItem(OVERRIDES, JSON.stringify(all));
  });
}

export function resetOverride(id: string): Promise<void> {
  return serial(async () => {
    const all = await readJSON<Record<string, Override>>(OVERRIDES, {});
    delete all[id];
    await LocalStorage.setItem(OVERRIDES, JSON.stringify(all));
  });
}

/** Built-in commands with the user's edits applied, flagged with `edited`. */
export async function loadBuiltIns(): Promise<AICommand[]> {
  const overrides = await loadOverrides();
  return BUILT_IN_COMMANDS.map((c) => {
    const o = overrides[c.id];
    return o ? { ...c, ...o, builtIn: true, edited: true } : { ...c, builtIn: true };
  });
}

export async function loadCommand(id: string): Promise<AICommand | undefined> {
  const [builtIns, custom] = await Promise.all([loadBuiltIns(), loadCustomCommands()]);
  return [...builtIns, ...custom].find((c) => c.id === id);
}
