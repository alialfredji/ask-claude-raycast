import { environment, getPreferenceValues } from "@raycast/api";
import { join } from "node:path";
import type { Effort, ModelAlias } from "./claude";

export interface Prefs {
  chatModel: ModelAlias;
  commandModel: ModelAlias;
  quickFixModel: ModelAlias;
  chatEffort: Effort;
  primaryAction: "paste" | "copy";
  continueChatWithin?: "never" | "5m" | "15m" | "1h";
  clipboardFallback: boolean;
  webSearchDefault: boolean;
  customInstructions?: string;
  claudePath?: string;
  oauthToken?: string;
}

export function prefs(): Prefs {
  return getPreferenceValues<Prefs>();
}

/** Sessions live in their own folder so they never mix with coding projects. */
export function workspaceDir(): string {
  return join(environment.supportPath, "workspace");
}

export const MODELS: { value: ModelAlias; title: string; hint: string }[] = [
  { value: "sonnet", title: "Sonnet", hint: "Fast and smart" },
  { value: "opus", title: "Opus", hint: "Deeper answers" },
  { value: "haiku", title: "Haiku", hint: "Fastest" },
  { value: "fable", title: "Fable", hint: "Most capable" },
];

export function modelTitle(model?: string): string {
  if (!model) return "Claude";
  const alias = MODELS.find((m) => m.value === model);
  if (alias) return alias.title;
  // claude-sonnet-5-5 -> Sonnet 5.5
  const m = /claude-([a-z]+)-(\d+)-(\d+)/.exec(model);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}`;
  return model;
}
