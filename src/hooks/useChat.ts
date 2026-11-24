import { Toast, showToast } from "@raycast/api";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClaudeActivity, ClaudeError, Effort, ImageInput, RunningClaude, runClaude } from "../lib/claude";
import { prefs, workspaceDir } from "../lib/prefs";
import { Chat, Turn, chatTitle, newId, saveChat, saveUsage } from "../lib/store";

export interface SendInput {
  label: string;
  prompt: string;
  imagePath?: string;
}

export interface ChatController {
  chat: Chat;
  streamingTurnId?: string;
  activity?: string;
  isStreaming: boolean;
  send: (input: SendInput) => void;
  regenerate: (model?: string) => void;
  stop: () => void;
  setModel: (model: string) => void;
  setWebSearch: (on: boolean) => void;
  setEffort: (effort: Effort) => void;
  replaceChat: (chat: Chat) => void;
}

const FLUSH_MS = 50;

function loadImage(path: string): ImageInput {
  const ext = extname(path).toLowerCase();
  const mediaType =
    ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".gif"
        ? "image/gif"
        : ext === ".webp"
          ? "image/webp"
          : "image/png";
  return { mediaType, base64: readFileSync(path).toString("base64") };
}

function activityLabel(a: ClaudeActivity, detail?: string): string | undefined {
  switch (a) {
    case "starting":
      return "Starting…";
    case "thinking":
      return "Thinking…";
    case "searching":
      return detail ? `Searching: ${detail}` : "Searching the web…";
    default:
      return undefined;
  }
}

/** Transcript fallback when a stored Claude Code session can't be resumed. */
function transcript(turns: Turn[]): string {
  return turns
    .filter((t) => t.answer)
    .map((t) => `User: ${t.prompt}\n\nAssistant: ${t.answer}`)
    .join("\n\n---\n\n");
}

export function useChat(initial: Chat): ChatController {
  const [chat, setChat] = useState<Chat>(initial);
  const [streamingTurnId, setStreamingTurnId] = useState<string>();
  const [activity, setActivity] = useState<string>();
  const chatRef = useRef(chat);
  const running = useRef<RunningClaude | undefined>(undefined);
  const flushTimer = useRef<NodeJS.Timeout | undefined>(undefined);
  const pendingText = useRef<{ turnId: string; text: string } | undefined>(undefined);

  const update = useCallback((fn: (c: Chat) => Chat) => {
    chatRef.current = fn(chatRef.current);
    setChat(chatRef.current);
  }, []);

  const patchTurn = useCallback(
    (turnId: string, patch: Partial<Turn>) =>
      update((c) => ({ ...c, turns: c.turns.map((t) => (t.id === turnId ? { ...t, ...patch } : t)) })),
    [update],
  );

  const flush = useCallback(() => {
    flushTimer.current = undefined;
    const p = pendingText.current;
    if (p) patchTurn(p.turnId, { answer: p.text });
  }, [patchTurn]);

  // Closing the view stops generation. The abort is deferred because React's dev-mode
  // StrictMode unmounts and immediately remounts every component; a real close never remounts.
  const pendingAbort = useRef<NodeJS.Timeout | undefined>(undefined);
  useEffect(() => {
    if (pendingAbort.current) clearTimeout(pendingAbort.current);
    pendingAbort.current = undefined;
    return () => {
      pendingAbort.current = setTimeout(() => running.current?.abort(), 250);
    };
  }, []);

  const run = useCallback(
    (turn: Turn, opts: { resumeSessionId?: string; resumeAt?: string; retryWithTranscript?: boolean }) => {
      const p = prefs();
      let images: ImageInput[] | undefined;
      try {
        images = turn.imagePath ? [loadImage(turn.imagePath)] : undefined;
      } catch {
        images = undefined;
      }
      let prompt = turn.prompt;
      if (opts.retryWithTranscript) {
        const earlier = transcript(chatRef.current.turns.filter((t) => t.id !== turn.id));
        if (earlier)
          prompt = `Here is our earlier conversation for context:\n\n${earlier}\n\n---\n\nNew message:\n${turn.prompt}`;
      }

      setStreamingTurnId(turn.id);
      setActivity("Starting…");
      const handle = runClaude(
        {
          prompt,
          systemPrompt: chatRef.current.systemPrompt,
          model: turn.model,
          effort: chatRef.current.effort ?? (chatRef.current.commandId ? p.commandEffort : p.chatEffort),
          resumeSessionId: opts.resumeSessionId,
          resumeAt: opts.resumeAt,
          webSearch: chatRef.current.webSearch,
          images,
          claudePath: p.claudePath,
          oauthToken: p.oauthToken,
          cwd: workspaceDir(),
        },
        {
          onText: (text) => {
            pendingText.current = { turnId: turn.id, text };
            if (!flushTimer.current) flushTimer.current = setTimeout(flush, FLUSH_MS);
          },
          onActivity: (a, d) => setActivity(activityLabel(a, d)),
          onUsage: (u) => void saveUsage(u),
        },
      );
      running.current = handle;

      const finish = () => {
        // A newer run may already be streaming; only reset shared state if this run is current.
        if (running.current === handle) {
          running.current = undefined;
          if (flushTimer.current) clearTimeout(flushTimer.current);
          flushTimer.current = undefined;
          pendingText.current = undefined;
          setActivity(undefined);
        }
        setStreamingTurnId((id) => (id === turn.id ? undefined : id));
      };

      handle.promise.then(
        (r) => {
          finish();
          patchTurn(turn.id, {
            answer: r.text,
            durationMs: r.durationMs,
            firstTokenMs: r.firstTokenMs,
            sessionId: r.sessionId,
            assistantUuid: r.assistantUuid,
            error: undefined,
          });
          update((c) => ({ ...c, sessionId: r.sessionId ?? c.sessionId, updatedAt: Date.now() }));
          void saveChat(chatRef.current);
        },
        (e: unknown) => {
          const err = e instanceof ClaudeError ? e : new ClaudeError(String(e), "failed");
          const partial =
            pendingText.current?.turnId === turn.id
              ? pendingText.current.text
              : chatRef.current.turns.find((t) => t.id === turn.id)?.answer;
          finish();
          if (err.kind === "session-missing" && !opts.retryWithTranscript) {
            // The CLI cleaned up the old session: start a new one and replay the transcript.
            update((c) => ({ ...c, sessionId: undefined }));
            run(turn, { retryWithTranscript: true });
            return;
          }
          if (err.kind === "aborted") {
            patchTurn(turn.id, { answer: partial ?? turn.answer, error: "Stopped" });
          } else {
            patchTurn(turn.id, {
              answer: partial ?? "",
              error: err.details ? `${err.message}\n\n${err.details}` : err.message,
            });
            void showToast({ style: Toast.Style.Failure, title: err.message, message: err.details?.slice(0, 200) });
          }
          update((c) => ({ ...c, updatedAt: Date.now() }));
          void saveChat(chatRef.current);
        },
      );
    },
    [flush, patchTurn, update],
  );

  const send = useCallback(
    (input: SendInput) => {
      running.current?.abort();
      const c = chatRef.current;
      const turn: Turn = {
        id: newId(),
        label: input.label,
        prompt: input.prompt,
        answer: "",
        model: c.model,
        createdAt: Date.now(),
        webSearch: c.webSearch,
        imagePath: input.imagePath,
      };
      update((cur) => ({
        ...cur,
        title: cur.turns.length === 0 ? chatTitle(input.label) : cur.title,
        turns: [...cur.turns, turn],
        updatedAt: Date.now(),
      }));
      run(turn, { resumeSessionId: c.sessionId });
    },
    [run, update],
  );

  const regenerate = useCallback(
    (model?: string) => {
      running.current?.abort();
      const c = chatRef.current;
      const last = c.turns[c.turns.length - 1];
      if (!last) return;
      const prev = c.turns[c.turns.length - 2];
      const turn: Turn = {
        ...last,
        id: newId(),
        answer: "",
        error: undefined,
        model: model ?? c.model,
        createdAt: Date.now(),
        durationMs: undefined,
        firstTokenMs: undefined,
        sessionId: undefined,
        assistantUuid: undefined,
      };
      update((cur) => ({ ...cur, model: model ?? cur.model, turns: [...cur.turns.slice(0, -1), turn] }));
      // Branch from the end of the previous turn so the discarded answer is not in context.
      if (prev?.sessionId && prev.assistantUuid) {
        run(turn, { resumeSessionId: prev.sessionId, resumeAt: prev.assistantUuid });
      } else if (prev) {
        run(turn, { retryWithTranscript: true });
      } else {
        run(turn, {});
      }
    },
    [run, update],
  );

  const stop = useCallback(() => running.current?.abort(), []);
  const setModel = useCallback((model: string) => update((c) => ({ ...c, model })), [update]);
  const setWebSearch = useCallback((on: boolean) => update((c) => ({ ...c, webSearch: on })), [update]);
  const setEffort = useCallback((effort: Effort) => update((c) => ({ ...c, effort })), [update]);
  const replaceChat = useCallback((next: Chat) => {
    running.current?.abort();
    chatRef.current = next;
    setChat(next);
  }, []);

  return {
    chat,
    streamingTurnId,
    activity,
    isStreaming: Boolean(streamingTurnId),
    send,
    regenerate,
    stop,
    setModel,
    setWebSearch,
    setEffort,
    replaceChat,
  };
}
