import { spawn, execFileSync, ChildProcess } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";

/**
 * Thin, fast wrapper around the local `claude` CLI (Claude Code) in print mode.
 *
 * Why the CLI: it is the supported way to use a Claude Pro/Max subscription
 * outside the Claude apps. We start it in a stripped-down mode (no tools, MCP,
 * hooks, plugins, skills or CLAUDE.md) so it behaves like a plain chat model and
 * the first token arrives in roughly a second.
 */

export type ModelAlias = "sonnet" | "opus" | "haiku" | "fable" | string;
export type Effort = "default" | "low" | "medium" | "high" | "xhigh" | "max";

export interface ImageInput {
  mediaType: string;
  base64: string;
}

export interface ClaudeRequest {
  prompt: string;
  systemPrompt: string;
  model: ModelAlias;
  effort?: Effort;
  /** Resume an earlier session so follow-ups keep their context. */
  resumeSessionId?: string;
  /** With resumeSessionId: rewind to this assistant message and branch into a new session (used by Regenerate). */
  resumeAt?: string;
  /** Let Claude use WebSearch / WebFetch. */
  webSearch?: boolean;
  images?: ImageInput[];
  /** Override the binary (from preferences). */
  claudePath?: string;
  /** Optional long-lived token from `claude setup-token`, if keychain login is unavailable. */
  oauthToken?: string;
  /** Working directory; sessions are stored per directory by the CLI. */
  cwd: string;
}

export interface RateLimitWindow {
  utilization: number;
  resetsAt: number;
  status: string;
}

export interface UsageInfo {
  fiveHour?: RateLimitWindow;
  sevenDay?: RateLimitWindow;
  status?: string;
  checkedAt: number;
}

export interface ClaudeResult {
  text: string;
  sessionId?: string;
  /** UUID of the final assistant message, used to branch from this point later. */
  assistantUuid?: string;
  model?: string;
  durationMs?: number;
  firstTokenMs?: number;
  costUsd?: number;
  usage?: UsageInfo;
  isError: boolean;
  errorMessage?: string;
}

export type ClaudeActivity = "starting" | "thinking" | "writing" | "searching" | "done";

export interface ClaudeCallbacks {
  onText?: (fullText: string) => void;
  onActivity?: (activity: ClaudeActivity, detail?: string) => void;
  onSession?: (sessionId: string, model: string) => void;
  onUsage?: (usage: UsageInfo) => void;
}

export type ClaudeErrorKind = "not-found" | "not-logged-in" | "rate-limited" | "session-missing" | "aborted" | "failed";

export class ClaudeError extends Error {
  readonly kind: ClaudeErrorKind;
  readonly details?: string;
  constructor(message: string, kind: ClaudeErrorKind, details?: string) {
    super(message);
    this.kind = kind;
    this.details = details;
  }
}

const CANDIDATE_PATHS = [
  join(homedir(), ".local/bin/claude"),
  join(homedir(), ".claude/local/claude"),
  "/opt/homebrew/bin/claude",
  "/usr/local/bin/claude",
  join(homedir(), ".npm-global/bin/claude"),
  join(homedir(), ".bun/bin/claude"),
];

let cachedPath: string | undefined;

export function resolveClaudePath(override?: string): string {
  const trimmed = override?.trim();
  if (trimmed) {
    const expanded = trimmed.startsWith("~") ? join(homedir(), trimmed.slice(1)) : trimmed;
    if (existsSync(expanded)) return expanded;
    throw new ClaudeError(`No Claude CLI at ${expanded}`, "not-found");
  }
  if (cachedPath && existsSync(cachedPath)) return cachedPath;
  const found = CANDIDATE_PATHS.find((p) => existsSync(p));
  if (found) {
    cachedPath = found;
    return found;
  }
  throw new ClaudeError(
    "Claude Code CLI not found",
    "not-found",
    "Install it with `curl -fsSL https://claude.ai/install.sh | bash`, or set its path in the extension preferences.",
  );
}

let shellEnvCache: Record<string, string> | undefined;

/** The user's login-shell environment, read once. Used as a fallback when the plain env can't find the login. */
function loginShellEnv(): Record<string, string> {
  if (shellEnvCache) return shellEnvCache;
  const out: Record<string, string> = {};
  try {
    const shell = process.env.SHELL || userInfo().shell || "/bin/zsh";
    const raw = execFileSync(shell, ["-l", "-c", "env -0"], {
      timeout: 5000,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    for (const entry of raw.split("\0")) {
      const i = entry.indexOf("=");
      if (i > 0) out[entry.slice(0, i)] = entry.slice(i + 1);
    }
  } catch {
    // Fall back to the plain environment.
  }
  shellEnvCache = out;
  return out;
}

/**
 * Environment for the CLI. Raycast starts extensions with a minimal environment: no USER,
 * LOGNAME or full PATH. Claude Code reads its login from the macOS keychain under $USER, so
 * without USER it reports "Not logged in" even though Terminal works.
 */
export function childEnv(oauthToken?: string, useLoginShell = false): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...(useLoginShell ? loginShellEnv() : {}), ...process.env };
  const me = userInfo();
  env.USER = env.USER || me.username;
  env.LOGNAME = env.LOGNAME || me.username;
  env.HOME = env.HOME || me.homedir || homedir();
  env.SHELL = env.SHELL || me.shell || "/bin/zsh";
  env.LANG = env.LANG || "en_US.UTF-8";
  // Raycast's Node runtime sets variables that must not leak into the CLI.
  delete env.NODE_OPTIONS;
  delete env.ELECTRON_RUN_AS_NODE;
  // An API key in the environment would bill the API instead of the subscription.
  delete env.ANTHROPIC_API_KEY;
  // Anything that could route requests (and the subscription token) somewhere else.
  for (const k of [
    "ANTHROPIC_BASE_URL",
    "ANTHROPIC_AUTH_TOKEN",
    "ANTHROPIC_CUSTOM_HEADERS",
    "CLAUDE_CODE_USE_BEDROCK",
    "CLAUDE_CODE_USE_VERTEX",
    "CLAUDE_CODE_USE_FOUNDRY",
  ]) {
    delete env[k];
  }
  // Variables from a surrounding Claude Code session must not change how this CLI behaves.
  for (const k of Object.keys(env)) {
    if (
      k === "CLAUDECODE" ||
      /^CLAUDE_CODE_(SESSION|CHILD|MESSAGING|ENTRYPOINT|EXECPATH)/.test(k) ||
      k === "CLAUDE_PID"
    ) {
      delete env[k];
    }
  }
  const extra = [join(env.HOME!, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  env.PATH = [...extra, env.PATH ?? ""].filter(Boolean).join(":");
  if (oauthToken?.trim()) env.CLAUDE_CODE_OAUTH_TOKEN = oauthToken.trim();
  return env;
}

export function buildArgs(req: ClaudeRequest): string[] {
  const args = [
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--model",
    req.model,
    "--system-prompt",
    req.systemPrompt,
    // Plain chat model: no user/project settings, hooks, plugins, MCP or skills.
    "--setting-sources",
    "",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--no-chrome",
  ];
  if (req.webSearch) {
    // Search only: WebFetch to arbitrary URLs would let injected text exfiltrate the chat.
    args.push("--tools", "WebSearch", "--allowedTools", "WebSearch");
  } else {
    args.push("--tools", "");
  }
  if (req.effort && req.effort !== "default") args.push("--effort", req.effort);
  if (req.resumeSessionId) {
    args.push("--resume", req.resumeSessionId);
    if (req.resumeAt) args.push("--resume-session-at", req.resumeAt, "--fork-session");
  }
  return args;
}

function userMessage(req: ClaudeRequest): string {
  const content: unknown[] = [];
  for (const img of req.images ?? []) {
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } });
  }
  content.push({ type: "text", text: req.prompt });
  return JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";
}

function parseUsage(info: Record<string, unknown> | undefined): UsageInfo | undefined {
  if (!info) return undefined;
  const windows = (info.unifiedWindows ?? {}) as Record<string, RateLimitWindow>;
  return {
    fiveHour: windows.five_hour,
    sevenDay: windows.seven_day,
    status: typeof info.status === "string" ? info.status : undefined,
    checkedAt: Date.now(),
  };
}

function classifyFailure(text: string): ClaudeError {
  const t = text.toLowerCase();
  if (t.includes("no conversation found") || (t.includes("session") && t.includes("not found"))) {
    return new ClaudeError("That conversation is no longer available", "session-missing", text);
  }
  if (t.includes("not logged in") || t.includes("/login") || t.includes("invalid api key") || t.includes("oauth")) {
    return new ClaudeError(
      "Claude Code is not signed in",
      "not-logged-in",
      "Run `claude` in Terminal and sign in. If Terminal works but Raycast doesn't, run `claude setup-token` and paste the token into the extension preferences.",
    );
  }
  if (t.includes("usage limit") || t.includes("rate limit") || t.includes("limit reached")) {
    return new ClaudeError("Claude usage limit reached", "rate-limited", text);
  }
  return new ClaudeError(text.split("\n")[0].slice(0, 200) || "Claude failed", "failed", text);
}

export interface RunningClaude {
  promise: Promise<ClaudeResult>;
  abort: () => void;
}

export function ensureDir(dir: string): string {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export function runClaude(req: ClaudeRequest, cb: ClaudeCallbacks = {}): RunningClaude {
  let aborted = false;
  let current = runOnce(req, cb, false);
  const promise = current.promise.catch((e: unknown) => {
    // Some setups only expose the keychain login with the full login-shell environment: retry once.
    if (!aborted && e instanceof ClaudeError && e.kind === "not-logged-in" && !req.oauthToken) {
      current = runOnce(req, cb, true);
      return current.promise;
    }
    throw e;
  });
  return {
    promise,
    abort: () => {
      aborted = true;
      current.abort();
    },
  };
}

function runOnce(req: ClaudeRequest, cb: ClaudeCallbacks, useLoginShell: boolean): RunningClaude {
  let child: ChildProcess | undefined;
  let aborted = false;

  const promise = new Promise<ClaudeResult>((resolve, reject) => {
    let bin: string;
    try {
      bin = resolveClaudePath(req.claudePath);
    } catch (e) {
      reject(e);
      return;
    }
    ensureDir(req.cwd);
    const started = Date.now();
    child = spawn(bin, buildArgs(req), {
      cwd: req.cwd,
      env: childEnv(req.oauthToken, useLoginShell),
      stdio: ["pipe", "pipe", "pipe"],
    });

    let text = "";
    let firstTokenMs: number | undefined;
    let sessionId: string | undefined;
    let model: string | undefined;
    let usage: UsageInfo | undefined;
    let assistantUuid: string | undefined;
    let stderr = "";
    let stdoutBuf = "";
    let result: ClaudeResult | undefined;
    let currentBlock: "text" | "thinking" | "tool" | undefined;
    let toolJson = "";
    let afterTool = false;

    cb.onActivity?.("starting");

    const handle = (line: string) => {
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line);
      } catch {
        return;
      }
      switch (ev.type) {
        case "system":
          if (ev.subtype === "init") {
            sessionId = ev.session_id as string;
            model = ev.model as string;
            cb.onSession?.(sessionId, model);
          }
          break;
        case "stream_event": {
          const e = ev.event as Record<string, unknown>;
          if (e.type === "content_block_start") {
            const block = e.content_block as Record<string, unknown>;
            if (block.type === "thinking" || block.type === "redacted_thinking") {
              currentBlock = "thinking";
              cb.onActivity?.("thinking");
            } else if (block.type === "server_tool_use" || block.type === "tool_use") {
              currentBlock = "tool";
              toolJson = "";
              cb.onActivity?.(
                "searching",
                block.name === "WebFetch" || block.name === "web_fetch" ? "Reading page" : "Searching the web",
              );
            } else if (block.type === "text") {
              currentBlock = "text";
              // Separate text written before and after a tool call.
              if (afterTool && text && !text.endsWith("\n\n")) text += "\n\n";
              afterTool = false;
              cb.onActivity?.("writing");
            } else {
              currentBlock = undefined;
            }
          } else if (e.type === "content_block_delta") {
            const d = e.delta as Record<string, unknown>;
            if (d.type === "text_delta" && typeof d.text === "string") {
              if (firstTokenMs === undefined) firstTokenMs = Date.now() - started;
              text += d.text;
              cb.onText?.(text);
            } else if (d.type === "input_json_delta" && typeof d.partial_json === "string") {
              toolJson += d.partial_json;
            }
          } else if (e.type === "content_block_stop") {
            if (currentBlock === "tool") {
              afterTool = true;
              const q = /"query"\s*:\s*"([^"]+)"/.exec(toolJson)?.[1] ?? /"url"\s*:\s*"([^"]+)"/.exec(toolJson)?.[1];
              if (q) cb.onActivity?.("searching", q);
            }
            currentBlock = undefined;
          }
          break;
        }
        case "assistant":
          if (typeof ev.uuid === "string") assistantUuid = ev.uuid;
          break;
        case "rate_limit_event":
          usage = parseUsage(ev.rate_limit_info as Record<string, unknown>);
          if (usage) cb.onUsage?.(usage);
          break;
        case "result": {
          const isError = Boolean(ev.is_error) || ev.subtype !== "success";
          const finalText = typeof ev.result === "string" ? ev.result : "";
          result = {
            // Streamed text is authoritative; fall back to the final result string.
            text: text || finalText,
            sessionId: (ev.session_id as string) ?? sessionId,
            assistantUuid,
            model,
            durationMs: Date.now() - started,
            firstTokenMs,
            costUsd: ev.total_cost_usd as number | undefined,
            usage,
            isError,
            errorMessage: isError ? finalText || String(ev.subtype) : undefined,
          };
          break;
        }
      }
    };

    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdoutBuf += chunk;
      let idx: number;
      while ((idx = stdoutBuf.indexOf("\n")) >= 0) {
        const line = stdoutBuf.slice(0, idx).trim();
        stdoutBuf = stdoutBuf.slice(idx + 1);
        if (line) handle(line);
      }
    });
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (err) => reject(new ClaudeError(`Could not start Claude: ${err.message}`, "failed")));
    child.on("close", (code) => {
      if (stdoutBuf.trim()) handle(stdoutBuf.trim());
      cb.onActivity?.("done");
      if (aborted) {
        reject(new ClaudeError("Stopped", "aborted"));
        return;
      }
      if (result && !result.isError) {
        resolve(result);
        return;
      }
      // The CLI prints the human-readable reason on stderr; the result event only has a subtype.
      const message =
        [stderr.trim(), result?.errorMessage].filter(Boolean).join("\n") || `Claude exited with code ${code}`;
      reject(classifyFailure(message));
    });

    child.stdin?.on("error", () => undefined);
    child.stdin?.end(userMessage(req));
  });

  return {
    promise,
    abort: () => {
      aborted = true;
      child?.kill("SIGTERM");
    },
  };
}
