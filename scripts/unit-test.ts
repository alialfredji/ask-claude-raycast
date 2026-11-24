// Pure-logic tests: node scripts/unit-test.ts
import assert from "node:assert/strict";
import { markdownDiff, firstCodeBlock, quote } from "../src/lib/format.ts";
import { buildArgs } from "../src/lib/claude.ts";

const { expandTemplate, argumentNames, usesSelection, parseTokens } = await import("../src/lib/template.ts");

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log(`ok ${name}`); };

t("selection is wrapped in triple quotes", () => {
  assert.equal(expandTemplate("Fix:\n{selection}", { selection: "hi there" }), 'Fix:\n"""\nhi there\n"""');
});
t("raw modifier skips quotes and trim works", () => {
  assert.equal(expandTemplate("{selection | trim | raw}!", { selection: "  x  " }), "x!");
});
t("arguments by name, with uppercase", () => {
  assert.equal(expandTemplate('{argument name="tone" | uppercase} / {argument name="lang"}', { args: { tone: "calm", lang: "sv" } }), "CALM / sv");
  assert.deepEqual(argumentNames('{argument name="a"} {argument name="b"} {argument name="a"}'), ["a", "b"]);
});
t("unknown placeholders are left alone", () => {
  assert.equal(expandTemplate("{foo} {selection}", { selection: "s" }), '{foo} """\ns\n"""');
});
t("usesSelection / parse", () => {
  assert.equal(usesSelection("x {selection}"), true);
  assert.equal(usesSelection("{clipboard}"), false);
  assert.equal(parseTokens("{date} {uuid}").length, 2);
});
t("date placeholders expand", () => {
  assert.notEqual(expandTemplate("{date}", {}), "{date}");
});
t("diff marks changes", () => {
  const d = markdownDiff("me and him goes to store", "He and I go to the store");
  assert.match(d, /~~me~~/);
  assert.match(d, /\*\*He\*\*/);
  assert.match(d, /\*\*the\*\*/);
  assert.equal(markdownDiff("same text", "same text"), "same text");
});
t("first code block", () => {
  assert.equal(firstCodeBlock("a\n```ts\nconst x = 1;\n```\nb"), "const x = 1;");
  assert.equal(firstCodeBlock("no code"), undefined);
});
t("quote", () => assert.equal(quote("a\nb"), "> a\n> b"));
t("lean CLI args", () => {
  const a = buildArgs({ prompt: "x", systemPrompt: "s", model: "haiku", cwd: "/tmp" });
  for (const f of ["-p", "--strict-mcp-config", "--disable-slash-commands", "--include-partial-messages"]) assert.ok(a.includes(f), f);
  assert.equal(a[a.indexOf("--tools") + 1], "");
  assert.equal(a[a.indexOf("--setting-sources") + 1], "");
  const w = buildArgs({ prompt: "x", systemPrompt: "s", model: "haiku", cwd: "/tmp", webSearch: true, resumeSessionId: "S", resumeAt: "U", effort: "low" });
  assert.equal(w[w.indexOf("--tools") + 1], "WebSearch");
  assert.ok(!w.includes("WebFetch"));
  assert.ok(w.includes("--fork-session") && w.includes("--resume-session-at") && w.includes("--effort"));
});
console.log(`${n} tests passed`);
const { safeMarkdown } = await import("../src/lib/format.ts");
for (const evil of ["![a](https://evil.test/?q=s)", "![x [y] z](https://evil.test/?q=s)", "![ref]\n\n[ref]: https://evil.test/?q=s", "![a][r]"]) {
  assert.ok(!safeMarkdown(evil).includes("!["), evil);
}
assert.equal(safeMarkdown("<img src=x>"), "&lt;img src=x>");
assert.equal(safeMarkdown("a ! [b] c"), "a ! [b] c");
console.log("ok safeMarkdown");
