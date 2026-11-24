import { environment, getPreferenceValues } from "@raycast/api";
import { join } from "node:path";
import type { Effort } from "./claude";

export interface Prefs {
  chatEffort: Effort;
  commandEffort: Effort;
  primaryAction: "paste" | "copy";
  continueChatWithin?: "never" | "5m" | "15m" | "1h";
  clipboardFallback: boolean;
  webSearchDefault: boolean;
  customInstructions?: string;
  claudePath?: string;
  oauthToken?: string;
}

export function prefs(): Prefs {
  const p = getPreferenceValues<Prefs>();
  return { ...p, chatEffort: p.chatEffort || "low", commandEffort: p.commandEffort || "low" };
}

/** Sessions live in their own folder so they never mix with coding projects. */
export function workspaceDir(): string {
  return join(environment.supportPath, "workspace");
}

export { modelTitle } from "./models";
