import { Action, ActionPanel, Clipboard, Detail, Form, Icon, useNavigation, Keyboard } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { useChat } from "../hooks/useChat";
import { firstCodeBlock, markdownDiff, quote, safeMarkdown, seconds } from "../lib/format";
import {
  Captured,
  argumentNames,
  captureSelection,
  expandTemplate,
  parseTokens,
  readBrowserTab,
} from "../lib/placeholders";
import { cachedModelSettings, effortTitle, modelOptions, modelTitle } from "../lib/models";
import { prefs } from "../lib/prefs";
import { AICommand, TONES, commandSystemPrompt } from "../lib/prompts";
import { newChat } from "../lib/store";
import { continueInClaudeCode } from "../lib/terminal";
import ChatView from "./ChatView";
import CommandForm from "./CommandForm";
import { EffortSubmenu, RegenerateWithSubmenu } from "./ModelPieces";

interface Props {
  command: AICommand;
  args?: Record<string, string>;
  /** Selection captured earlier (e.g. when the AI Commands list opened). */
  captured?: Captured;
}

type Prepared = { prompt: string; input?: string; source: string } | { error: string; hint: string };

async function prepare(command: AICommand, args: Record<string, string>, captured?: Captured): Promise<Prepared> {
  const p = prefs();
  const names = new Set(parseTokens(command.prompt).map((t) => t.name));
  let selection: string | undefined;
  let source = "";
  if (names.has("selection")) {
    const cap = captured ?? (await captureSelection(p.clipboardFallback));
    if (!cap.selection) {
      return {
        error: "No text selected",
        hint: p.clipboardFallback
          ? "Select some text in any app (or copy it), then run the command again."
          : "Select some text in any app, then run the command again.",
      };
    }
    selection = cap.selection;
    source = cap.source === "clipboard" ? "Clipboard" : "Selected text";
  }
  const clipboard = names.has("clipboard") ? ((await Clipboard.readText()) ?? "") : undefined;
  let browserTab: string | undefined;
  if (names.has("browser-tab")) {
    try {
      browserTab = await readBrowserTab();
      source = "Browser tab";
    } catch (e) {
      return {
        error: "Couldn't read the browser tab",
        hint: `${e instanceof Error ? e.message : String(e)}\n\nInstall the [Raycast browser extension](https://www.raycast.com/browser-extension) and keep the page open in the front.`,
      };
    }
  }
  for (const n of argumentNames(command.prompt)) {
    if (!args[n]?.trim()) return { error: `Missing ${n}`, hint: `Run the command again and fill in “${n}”.` };
  }
  return {
    prompt: expandTemplate(command.prompt, { selection, clipboard, browserTab, args }),
    input: selection,
    source,
  };
}

function runLabel(command: AICommand, args: Record<string, string>): string {
  const vals = Object.values(args).filter((v) => v?.trim());
  return vals.length ? `${command.title}: ${vals.join(", ")}` : command.title;
}

export default function RunCommand({ command, args = {}, captured }: Props) {
  const p = prefs();
  const c = useChat(
    newChat({
      model: command.model || cachedModelSettings().command,
      effort: command.effort,
      systemPrompt: commandSystemPrompt(command.output, p.customInstructions),
      webSearch: false,
      commandId: command.id,
      title: command.title,
    }),
  );
  const [prep, setPrep] = useState<Prepared>();
  const [showChanges, setShowChanges] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const { push } = useNavigation();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void prepare(command, args, captured).then((r) => {
      setPrep(r);
      if ("prompt" in r) c.send({ label: runLabel(command, args), prompt: r.prompt });
    });
  }, []);

  if (prep && "error" in prep) {
    return <Detail navigationTitle={command.title} markdown={`## ${prep.error}\n\n${prep.hint}`} />;
  }

  const turn = c.chat.turns[c.chat.turns.length - 1];
  const answer = turn?.answer ?? "";
  const input = prep && "prompt" in prep ? prep.input : undefined;
  const done = !c.isStreaming && Boolean(turn) && !turn.error;
  const isReplace = command.output === "replace";

  let body: string;
  if (!turn) body = "_Reading input…_";
  else if (showOriginal && input) body = input;
  else if (showChanges && input && done) body = markdownDiff(input, answer);
  else body = answer || (c.isStreaming ? `_${c.activity ?? "Thinking…"}_` : "");
  if (turn?.error && turn.error !== "Stopped") body += `\n\n**Error:** ${turn.error}`;
  if (turn?.error === "Stopped") body += "\n\n_Stopped_";
  if (done && !showOriginal) {
    const meta = [
      modelTitle(turn.model),
      `${effortTitle(c.chat.effort ?? p.commandEffort)} effort`,
      seconds(turn.durationMs),
      prep && "source" in prep ? prep.source : "",
    ].filter(Boolean);
    body += `\n\n---\n\n\`${meta.join(" · ")}\``;
  }
  if (showOriginal) body = `${quote("Original")}\n\n${body}`;

  const paste = (
    <Action.Paste
      title={
        isReplace
          ? prep && "source" in prep && prep.source === "Selected text"
            ? "Replace Selection"
            : "Paste Result"
          : "Paste Answer"
      }
      content={answer}
    />
  );
  const copy = <Action.CopyToClipboard title={isReplace ? "Copy Result" : "Copy Answer"} content={answer} />;
  const primary = isReplace || p.primaryAction === "paste" ? [paste, copy] : [copy, paste];
  const code = firstCodeBlock(answer);

  return (
    <Detail
      navigationTitle={turn?.label ?? command.title}
      isLoading={c.isStreaming || !prep}
      markdown={safeMarkdown(body)}
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            {c.isStreaming && (
              <Action title="Stop" icon={Icon.Stop} shortcut={Keyboard.Shortcut.Common.Pin} onAction={c.stop} />
            )}
            {done && primary}
            {turn && (
              <Action
                title="Continue in Chat"
                icon={Icon.Bubble}
                shortcut={{ modifiers: ["cmd"], key: "j" }}
                onAction={() => {
                  c.stop();
                  push(<ChatView initialChat={c.chat} />);
                }}
              />
            )}
          </ActionPanel.Section>
          <ActionPanel.Section>
            {isReplace && input && done && (
              <Action
                title={showChanges ? "Hide Changes" : "Show Changes"}
                icon={Icon.Eye}
                shortcut={{ modifiers: ["cmd"], key: "d" }}
                onAction={() => setShowChanges((v) => !v)}
              />
            )}
            {input && (
              <Action
                title={showOriginal ? "Show Result" : "Show Original"}
                icon={Icon.Document}
                shortcut={Keyboard.Shortcut.Common.Open}
                onAction={() => setShowOriginal((v) => !v)}
              />
            )}
            {turn && (
              <Action
                title="Regenerate"
                icon={Icon.ArrowClockwise}
                shortcut={Keyboard.Shortcut.Common.Refresh}
                onAction={() => c.regenerate()}
              />
            )}
            {turn && <RegenerateWithSubmenu models={modelOptions(c.chat.model)} onPick={(id) => c.regenerate(id)} />}
            {turn && (
              <EffortSubmenu
                title="Regenerate with Effort…"
                value={c.chat.effort ?? p.commandEffort}
                onPick={(e) => {
                  c.setEffort(e);
                  c.regenerate();
                }}
              />
            )}
            <Action.Push
              title={command.builtIn ? "Edit Built-in Command" : "Edit Command"}
              icon={Icon.Pencil}
              shortcut={{ modifiers: ["cmd", "shift"], key: "," }}
              target={<CommandForm initial={command} />}
            />
            {code && (
              <Action.CopyToClipboard
                title="Copy Code Block"
                content={code}
                shortcut={Keyboard.Shortcut.Common.CopyName}
              />
            )}
            {c.chat.sessionId && (
              <Action
                title="Continue in Claude Code"
                icon={Icon.Terminal}
                shortcut={{ modifiers: ["cmd", "shift"], key: "t" }}
                onAction={() => void continueInClaudeCode(c.chat.sessionId!)}
              />
            )}
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}

/** Collects {argument} values for custom commands, then runs them. */
export function ArgumentsForm({ command, captured }: { command: AICommand; captured?: Captured }) {
  const { push } = useNavigation();
  const names = argumentNames(command.prompt);
  return (
    <Form
      navigationTitle={command.title}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Run Command"
            icon={Icon.Play}
            onSubmit={(values: Record<string, string>) =>
              push(<RunCommand command={command} args={values} captured={captured} />)
            }
          />
        </ActionPanel>
      }
    >
      {names.map((n, i) =>
        n === "tone" ? (
          <Form.Dropdown key={n} id={n} title="Tone" autoFocus={i === 0}>
            {TONES.map((t) => (
              <Form.Dropdown.Item key={t} value={t} title={t} />
            ))}
          </Form.Dropdown>
        ) : (
          <Form.TextField key={n} id={n} title={n[0].toUpperCase() + n.slice(1)} autoFocus={i === 0} />
        ),
      )}
    </Form>
  );
}
