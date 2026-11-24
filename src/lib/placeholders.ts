import { BrowserExtension, Clipboard, environment, getSelectedText } from "@raycast/api";

export * from "./template";

export type InputSource = "selection" | "clipboard" | "none";

export interface Captured {
  selection?: string;
  source: InputSource;
}

/**
 * Read the selected text of the frontmost app, falling back to the clipboard.
 * Call this first in a command, before other awaits, while focus is still on the source app.
 */
export async function captureSelection(clipboardFallback: boolean): Promise<Captured> {
  try {
    const text = await getSelectedText();
    if (text.trim()) return { selection: text, source: "selection" };
  } catch {
    // Nothing selected, or the app doesn't expose its selection.
  }
  if (clipboardFallback) {
    const clip = await Clipboard.readText();
    if (clip?.trim()) return { selection: clip, source: "clipboard" };
  }
  return { source: "none" };
}

export async function readBrowserTab(): Promise<string> {
  if (!environment.canAccess(BrowserExtension)) {
    throw new Error("Install the Raycast browser extension to use {browser-tab}.");
  }
  const tabs = await BrowserExtension.getTabs();
  const active = tabs.find((t) => t.active);
  const content = await BrowserExtension.getContent({ format: "markdown", tabId: active?.id });
  const header = active ? `Title: ${active.title ?? ""}\nURL: ${active.url}\n\n` : "";
  // Keep very long pages within a sensible prompt size.
  return header + content.slice(0, 120_000);
}

