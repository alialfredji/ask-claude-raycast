import { Detail, LaunchProps } from "@raycast/api";
import { useEffect, useState } from "react";
import { loadModelSettings } from "../lib/models";
import type { AICommand } from "../lib/prompts";
import { loadCommand } from "../lib/store";
import RunCommand from "./RunCommand";

/** Builds a top-level Raycast command for one built-in AI command, with the user's edits applied. */
export function presetCommand(id: string, defaults: Record<string, string> = {}) {
  return function Command(props: LaunchProps) {
    const [command, setCommand] = useState<AICommand | null>();
    useEffect(() => {
      void Promise.all([loadCommand(id), loadModelSettings()]).then(([c]) => setCommand(c ?? null));
    }, []);
    if (command === undefined) return <Detail isLoading markdown="" />;
    if (command === null) return <Detail markdown={`Unknown command: ${id}`} />;
    const args: Record<string, string> = { ...defaults };
    for (const [k, v] of Object.entries((props.arguments ?? {}) as Record<string, string>)) {
      if (v?.trim()) args[k] = v.trim();
    }
    return <RunCommand command={command} args={args} />;
  };
}
