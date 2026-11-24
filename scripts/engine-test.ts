// Live smoke test of the CLI engine, outside Raycast: node scripts/engine-test.ts
import { runClaude } from "../src/lib/claude.ts";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cwd = join(tmpdir(), "ask-claude-engine-test");
const sys = "You are a concise assistant. Answer in plain text.";
const model = process.argv[2] ?? "sonnet";
let ok = true;
async function turn(label: string, prompt: string, extra: Record<string, unknown> = {}) {
  const t0 = Date.now();
  let first = 0, updates = 0, acts: string[] = [];
  const r = await runClaude({ prompt, systemPrompt: sys, model, cwd, ...extra }, {
    onText: () => { updates++; if (!first) first = Date.now() - t0; },
    onActivity: (a, d) => acts.push(d ? `${a}(${d})` : a),
  }).promise;
  console.log(`${label}: first=${first}ms total=${Date.now() - t0}ms updates=${updates} model=${r.model} session=${r.sessionId?.slice(0, 8)} 5h=${r.usage?.fiveHour?.utilization}`);
  console.log(`  acts=${[...new Set(acts)].join(",")}`);
  console.log(`  text=${JSON.stringify(r.text.slice(0, 160))}`);
  return r;
}
const a = await turn("turn1", "Remember the code word: pineapple. Reply 'ok'.");
const b = await turn("follow-up", "What was the code word? One word.", { resumeSessionId: a.sessionId });
if (!/pineapple/i.test(b.text)) { ok = false; console.log("FAIL: follow-up lost context"); }
if (b.sessionId !== a.sessionId) console.log("note: session id changed on resume");
// regenerate: branch from turn1's assistant message, so the follow-up must not be in context
const c1 = await turn("t-a", "Remember: the colour is red. Reply ok.");
await turn("t-b", "Change it: the colour is now blue. Reply ok.", { resumeSessionId: c1.sessionId });
const regen = await turn("regen", "What colour did I say? One word.", { resumeSessionId: c1.sessionId, resumeAt: c1.assistantUuid });
if (!/red/i.test(regen.text)) { ok = false; console.log("FAIL: regenerate branch saw later turns", c1.assistantUuid); }
if (regen.sessionId === c1.sessionId) { ok = false; console.log("FAIL: regenerate did not fork"); }
await turn("effort-low", "Fix grammar, output only the text: 'me and him goes to store yesterday'", { effort: "low" });
// abort
const run = runClaude({ prompt: "Count from 1 to 200, one per line.", systemPrompt: sys, model, cwd }, {});
setTimeout(() => run.abort(), 1500);
try { await run.promise; ok = false; console.log("FAIL: abort did not reject"); } catch (e) { console.log(`abort: ${(e as Error).message} (${(e as { kind: string }).kind})`); }
// bad session
try { await runClaude({ prompt: "hi", systemPrompt: sys, model, cwd, resumeSessionId: "00000000-0000-4000-8000-000000000000" }).promise; console.log("bad session: unexpectedly succeeded"); }
catch (e) { console.log(`bad session: ${(e as Error).message} (${(e as { kind: string }).kind})`); }
console.log(ok ? "ENGINE OK" : "ENGINE FAILED");
