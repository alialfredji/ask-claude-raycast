import { randomUUID } from "node:crypto";

/**
 * Raycast-style dynamic placeholders for AI command prompts:
 * {selection} {clipboard} {browser-tab} {argument name="x"} {date} {time} {datetime} {day} {uuid}
 * with modifiers like {clipboard | trim | raw}. Content placeholders are wrapped in
 * triple quotes (as Raycast does) unless `| raw` is used.
 */

const TOKEN = /\{([a-z-]+)((?:\s+[a-z]+="[^"]*")*)((?:\s*\|\s*[a-z-]+)*)\s*\}/gi;

export interface ParsedToken {
  raw: string;
  name: string;
  attrs: Record<string, string>;
  modifiers: string[];
}

export function parseTokens(template: string): ParsedToken[] {
  const out: ParsedToken[] = [];
  for (const m of template.matchAll(TOKEN)) {
    const attrs: Record<string, string> = {};
    for (const a of m[2].matchAll(/([a-z]+)="([^"]*)"/gi)) attrs[a[1]] = a[2];
    const modifiers = m[3]
      .split("|")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    out.push({ raw: m[0], name: m[1].toLowerCase(), attrs, modifiers });
  }
  return out;
}

/** Names of {argument name="..."} placeholders, in order, without duplicates. */
export function argumentNames(template: string): string[] {
  const names: string[] = [];
  for (const t of parseTokens(template)) {
    if (t.name === "argument") {
      const n = t.attrs.name ?? "input";
      if (!names.includes(n)) names.push(n);
    }
  }
  return names;
}

export function usesSelection(template: string): boolean {
  return parseTokens(template).some((t) => t.name === "selection");
}

export function usesBrowserTab(template: string): boolean {
  return parseTokens(template).some((t) => t.name === "browser-tab");
}

function applyModifiers(value: string, modifiers: string[]): string {
  let v = value;
  for (const m of modifiers) {
    if (m === "trim") v = v.trim();
    else if (m === "uppercase") v = v.toUpperCase();
    else if (m === "lowercase") v = v.toLowerCase();
    else if (m === "percent-encode") v = encodeURIComponent(v);
    else if (m === "json-stringify") v = JSON.stringify(v);
  }
  return v;
}

const CONTENT = new Set(["selection", "clipboard", "browser-tab"]);

export interface ExpandInput {
  selection?: string;
  clipboard?: string;
  browserTab?: string;
  args?: Record<string, string>;
}

export function expandTemplate(template: string, input: ExpandInput): string {
  const now = new Date();
  return template.replace(TOKEN, (raw) => {
    const [t] = parseTokens(raw);
    if (!t) return raw;
    let value: string | undefined;
    switch (t.name) {
      case "selection":
        value = input.selection ?? "";
        break;
      case "clipboard":
        value = input.clipboard ?? "";
        break;
      case "browser-tab":
        value = input.browserTab ?? "";
        break;
      case "argument":
        value = input.args?.[t.attrs.name ?? "input"] ?? t.attrs.default ?? "";
        break;
      case "date":
        value = now.toLocaleDateString();
        break;
      case "time":
        value = now.toLocaleTimeString();
        break;
      case "datetime":
        value = now.toLocaleString();
        break;
      case "day":
        value = now.toLocaleDateString(undefined, { weekday: "long" });
        break;
      case "uuid":
        value = randomUUID();
        break;
      default:
        return raw;
    }
    value = applyModifiers(value, t.modifiers);
    if (CONTENT.has(t.name) && !t.modifiers.includes("raw")) return `"""\n${value}\n"""`;
    return value;
  });
}
