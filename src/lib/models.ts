import { LocalStorage } from "@raycast/api";
import { useCallback, useEffect, useState } from "react";
import type { Effort } from "./claude";

/**
 * Models and their defaults live in LocalStorage (not Raycast preferences) so any
 * model ID can be added and picked as a default from inside the extension.
 */

export interface ModelOption {
  id: string;
  title: string;
  hint?: string;
  custom?: boolean;
}

export interface ModelSettings {
  chat: string;
  command: string;
  quickFix: string;
  custom: { id: string; name?: string }[];
}

export type DefaultSlot = "chat" | "command" | "quickFix";

export const SLOT_TITLES: Record<DefaultSlot, string> = {
  chat: "Chat",
  command: "AI Commands",
  quickFix: "Quick Fix",
};

export const BUILT_IN_MODELS: ModelOption[] = [
  { id: "sonnet", title: "Sonnet", hint: "Fast and smart" },
  { id: "opus", title: "Opus", hint: "Deeper answers" },
  { id: "haiku", title: "Haiku", hint: "Fastest" },
  { id: "fable", title: "Fable", hint: "Most capable" },
];

export const EFFORTS: { value: Effort; title: string }[] = [
  { value: "low", title: "Low (fastest)" },
  { value: "medium", title: "Medium" },
  { value: "high", title: "High" },
  { value: "xhigh", title: "Extra High" },
  { value: "max", title: "Max (slowest)" },
  { value: "default", title: "Model Default" },
];

export function effortTitle(e?: Effort): string {
  return EFFORTS.find((x) => x.value === e)?.title.replace(/ \(.*\)$/, "") ?? "Model Default";
}

const KEY = "model-settings.v1";
export const DEFAULT_SETTINGS: ModelSettings = { chat: "sonnet", command: "sonnet", quickFix: "haiku", custom: [] };

let cache: ModelSettings | undefined;

export function cachedModelSettings(): ModelSettings {
  return cache ?? DEFAULT_SETTINGS;
}

export async function loadModelSettings(): Promise<ModelSettings> {
  const raw = await LocalStorage.getItem<string>(KEY);
  let parsed: Partial<ModelSettings> = {};
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    parsed = {};
  }
  cache = { ...DEFAULT_SETTINGS, ...parsed, custom: parsed.custom ?? [] };
  return cache;
}

export async function saveModelSettings(next: ModelSettings): Promise<void> {
  cache = next;
  await LocalStorage.setItem(KEY, JSON.stringify(next));
}

export async function setDefaultModel(slot: DefaultSlot, id: string): Promise<ModelSettings> {
  const s = await loadModelSettings();
  const next = { ...s, [slot]: id };
  await saveModelSettings(next);
  return next;
}

export async function addCustomModel(id: string, name?: string): Promise<ModelSettings> {
  const s = await loadModelSettings();
  const clean = id.trim();
  const custom = [...s.custom.filter((m) => m.id !== clean), { id: clean, name: name?.trim() || undefined }];
  const next = { ...s, custom };
  await saveModelSettings(next);
  return next;
}

export async function removeCustomModel(id: string): Promise<ModelSettings> {
  const s = await loadModelSettings();
  const next: ModelSettings = { ...s, custom: s.custom.filter((m) => m.id !== id) };
  // Defaults pointing at a removed model fall back to the built-in defaults.
  for (const slot of ["chat", "command", "quickFix"] as DefaultSlot[]) {
    if (next[slot] === id) next[slot] = DEFAULT_SETTINGS[slot];
  }
  await saveModelSettings(next);
  return next;
}

export function allModels(s: ModelSettings = cachedModelSettings()): ModelOption[] {
  return [
    ...BUILT_IN_MODELS,
    ...s.custom
      .filter((c) => !BUILT_IN_MODELS.some((b) => b.id === c.id))
      .map((c) => ({ id: c.id, title: c.name || c.id, hint: c.name ? c.id : "Custom", custom: true })),
  ];
}

/** Options for a picker, making sure `current` is present even if it's not in the list any more. */
export function modelOptions(current?: string, s?: ModelSettings): ModelOption[] {
  const list = allModels(s);
  if (current && !list.some((m) => m.id === current)) list.push({ id: current, title: current, custom: true });
  return list;
}

export function modelTitle(model?: string): string {
  if (!model) return "Claude";
  const known = allModels().find((m) => m.id === model);
  if (known) return known.title;
  // claude-sonnet-5-5 -> Sonnet 5.5
  const m = /^claude-([a-z]+)-(\d+)-(\d+)/.exec(model);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}`;
  return model;
}

export function useModelSettings() {
  const [settings, setSettings] = useState<ModelSettings>(cachedModelSettings());
  const [loaded, setLoaded] = useState(Boolean(cache));
  const reload = useCallback(() => {
    void loadModelSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
  }, []);
  useEffect(reload, []);
  return { settings, loaded, reload, setSettings };
}
