import { Detail, LaunchProps } from "@raycast/api";
import { findBuiltIn } from "../lib/prompts";
import RunCommand from "./RunCommand";

/** Builds a top-level Raycast command for one built-in AI command preset. */
export function presetCommand(id: string, defaults: Record<string, string> = {}) {
  return function Command(props: LaunchProps) {
    const command = findBuiltIn(id);
    if (!command) return <Detail markdown={`Unknown command: ${id}`} />;
    const args: Record<string, string> = { ...defaults };
    for (const [k, v] of Object.entries((props.arguments ?? {}) as Record<string, string>)) {
      if (v?.trim()) args[k] = v.trim();
    }
    return <RunCommand command={command} args={args} />;
  };
}
