import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { discoverFeedback } from "../dist/index.js";

// No network: every response and all page URLs in these cases are synthetic.
const doc = "https://app.example/.well-known/agent-feedback.json";
const endpoint = "https://app.example/v1/feedback";
function mockDiscovery(t, payload, status = 200) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    calls.push(String(input));
    return new Response(JSON.stringify(payload), { status });
  });
  return calls;
}

test("a link to a specific screen still discovers at the origin root", async (t) => {
  const calls = mockDiscovery(t, { feedbackEndpoint: endpoint });
  assert.equal(await discoverFeedback("https://app.example/library/42?tab=notes#clip"), endpoint);
  assert.deepEqual(calls, [doc]);
});

test("origin-relative endpoint is usable from any visiting agent", async (t) => {
  mockDiscovery(t, { feedbackEndpoint: "/v1/feedback" });
  assert.equal(await discoverFeedback("https://app.example/"), endpoint);
});

test("absolute endpoint on another host remains supported", async (t) => {
  const absolute = "https://feedback.example/receiver";
  mockDiscovery(t, { feedbackEndpoint: absolute });
  assert.equal(await discoverFeedback("https://app.example"), absolute);
});

test("a missing document is not a discovered endpoint", async (t) => {
  mockDiscovery(t, {}, 404);
  assert.equal(await discoverFeedback("https://app.example"), null);
});

test("non-text endpoint is not reported as usable", async (t) => {
  mockDiscovery(t, { feedbackEndpoint: 17 });
  assert.equal(await discoverFeedback("https://app.example"), null);
});

test("the public copyable example skips submission when discovery fails", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const snippet = html.match(/<pre>(const endpoint = await discoverFeedback[\s\S]*?)<\/pre>/)[1];
  const AsyncFunction = (async function() {}).constructor;
  let submissions = 0;
  const demo = new AsyncFunction("discoverFeedback", "sendTicket", snippet);
  await demo(async () => null, async () => { submissions++; });
  assert.equal(submissions, 0);
  await demo(async () => endpoint, async (url) => { assert.equal(url, endpoint); submissions++; });
  assert.equal(submissions, 1);
});
