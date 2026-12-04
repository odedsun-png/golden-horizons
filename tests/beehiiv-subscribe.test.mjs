// Dependency-free tests for the beehiiv signup + save-answers logic.
// Run:
//   tsc --outDir /tmp/gh-beehiiv --module es2022 --target es2022 --skipLibCheck --ignoreConfig src/lib/beehiiv.ts
//   BEEHIIV_LIB=/tmp/gh-beehiiv/beehiiv.js node --test tests/beehiiv-subscribe.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const libPath = process.env.BEEHIIV_LIB || "/tmp/gh-beehiiv/beehiiv.js";
const lib = await import(pathToFileURL(path.resolve(libPath)).href);
const require = createRequire(import.meta.url);
const saveAnswers = require("../netlify/functions/save-answers.js");

const KEY = "test_secret_key_123";
const ENV = { BEEHIIV_API_KEY: KEY };
const NOW = new Date("2026-12-04T15:00:00Z");

function res(status, body) {
  const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return new Response(status === 204 ? null : text, { status });
}

// fetch mock: queue of responders, records calls.
function mockFetch(...responders) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init });
    const r = responders.shift();
    if (!r) throw new Error("unexpected fetch");
    return typeof r === "function" ? r(url, init) : r;
  };
  fn.calls = calls;
  return fn;
}

const logs = [];
const log = (m) => logs.push(m);

function assertNoSecret(result) {
  assert.ok(!JSON.stringify(result).includes(KEY), "API key leaked in response");
}

const run = (body, fetchImpl, extra = {}) =>
  lib.handleSubscribe(body, { env: ENV, fetchImpl, now: NOW, log, ...extra });

test("new subscriber: lookup 404 then create 201 -> success with correct body", async () => {
  const f = mockFetch(res(404, { errors: [] }), res(201, { data: { id: "sub_1" } }));
  const r = await run(
    { email: "  Jane@Example.COM ", firstName: " Jane ", lastName: "Doe", location: "homepage_box" },
    f
  );
  assert.deepEqual(r, { status: 200, body: { success: true } });
  assert.equal(f.calls.length, 2);
  const [lookup, create] = f.calls;
  assert.equal(lookup.init.method, "GET");
  assert.equal(
    lookup.url,
    "https://api.beehiiv.com/v2/publications/pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154/subscriptions/by_email/jane%40example.com"
  );
  assert.equal(create.init.method, "POST");
  assert.equal(create.url, "https://api.beehiiv.com/v2/publications/pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154/subscriptions");
  assert.equal(create.init.headers.Authorization, `Bearer ${KEY}`);
  const body = JSON.parse(create.init.body);
  assert.deepEqual(body, {
    email: "jane@example.com",
    reactivate_existing: false,
    send_welcome_email: false,
    utm_source: "golden-horizons.org",
    utm_medium: "website",
    utm_campaign: "homepage_box",
    referring_site: "golden-horizons.org",
    custom_fields: [
      { name: "first_name", value: "Jane" },
      { name: "last_name", value: "Doe" },
      { name: "source", value: "website_homepage_box" },
      { name: "signup_date", value: "2026-12-04" },
    ],
  });
  assert.ok(!JSON.stringify(body).includes("fb_lead_ad"));
  assert.ok(!JSON.stringify(body).includes("gh_interest"));
  assert.ok(!("double_opt_override" in body));
  assertNoSecret(r);
});

test("existing active subscriber: lookup 200 -> success, no create/overwrite", async () => {
  const f = mockFetch(res(200, { data: { id: "sub_1", status: "active" } }));
  const r = await run({ email: "a@b.co" }, f);
  assert.deepEqual(r, { status: 200, body: { success: true } });
  assert.equal(f.calls.length, 1);
});

test("unsubscribed subscriber: lookup 200 inactive -> same success, never reactivated", async () => {
  const f = mockFetch(res(200, { data: { id: "sub_1", status: "inactive" } }));
  const r = await run({ email: "gone@b.co" }, f);
  assert.deepEqual(r, { status: 200, body: { success: true } });
  assert.equal(f.calls.length, 1, "no POST for unsubscribed user");
});

test("create race: duplicate 400/409 -> success", async () => {
  for (const dup of [res(409, "conflict"), res(400, { errors: [{ message: "Subscription already exists" }] })]) {
    const r = await run({ email: "a@b.co" }, mockFetch(res(404, {}), dup));
    assert.deepEqual(r, { status: 200, body: { success: true } });
  }
});

test("invalid email -> 400, no upstream call", async () => {
  for (const email of ["", "nope", "a@b", "a b@c.com", "x@y..com", "a".repeat(250) + "@b.com", 42, null]) {
    const f = mockFetch();
    const r = await run({ email }, f);
    assert.deepEqual(r, { status: 400, body: { error: lib.MSG_INVALID_EMAIL } });
    assert.equal(f.calls.length, 0);
  }
  const r2 = await run("not-an-object", mockFetch());
  assert.equal(r2.status, 400);
});

test("beehiiv rejects email on create (400 mentioning email) -> 400 invalid message, no body echo", async () => {
  logs.length = 0;
  const r = await run({ email: "leak@b.co" }, mockFetch(res(404, {}), res(400, { errors: [{ message: "Email leak@b.co is invalid SECRETDETAIL" }] })));
  assert.deepEqual(r, { status: 400, body: { error: lib.MSG_INVALID_EMAIL } });
  assert.ok(!JSON.stringify(r).includes("SECRETDETAIL"));
  assert.ok(!logs.join("\n").includes("leak@b.co"), "email must not be logged");
  assert.ok(!logs.join("\n").includes("SECRETDETAIL"), "body text must not be logged");
  assert.ok(logs.some((l) => l.includes("keys=errors,message")));
});

test("non-email 400/422 from beehiiv -> 502 generic, logs field names only", async () => {
  for (const status of [400, 422]) {
    logs.length = 0;
    const r = await run(
      { email: "a@b.co" },
      mockFetch(res(404, {}), res(status, { errors: [{ code: "invalid_param", field: "custom_fields", message: "Unknown field SECRETDETAIL" }] }))
    );
    assert.deepEqual(r, { status: 502, body: { error: lib.MSG_GENERIC_ERROR } });
    assert.ok(!logs.join("\n").includes("SECRETDETAIL"));
    assert.ok(!logs.join("\n").includes(KEY));
    assert.ok(logs.some((l) => l.includes("keys=code,errors,field,message")));
  }
});

test("429 / 500 / 401 upstream -> 502 friendly error, no upstream body", async () => {
  for (const [first, second] of [
    [res(429, "rate limited UPSTREAM"), null],
    [res(500, "boom UPSTREAM"), null],
    [res(404, {}), res(429, "rate limited UPSTREAM")],
    [res(404, {}), res(503, "down UPSTREAM")],
    [res(401, "bad key UPSTREAM"), null],
  ]) {
    const f = mockFetch(...[first, second].filter(Boolean));
    const r = await run({ email: "a@b.co" }, f);
    assert.deepEqual(r, { status: 502, body: { error: lib.MSG_GENERIC_ERROR } });
    assert.ok(!JSON.stringify(r).includes("UPSTREAM"));
    assertNoSecret(r);
  }
});

test("network error -> 502 friendly", async () => {
  const f = mockFetch(() => { throw new TypeError("fetch failed " + KEY); });
  const r = await run({ email: "a@b.co" }, f);
  assert.deepEqual(r, { status: 502, body: { error: lib.MSG_GENERIC_ERROR } });
  assertNoSecret(r);
});

test("timeout -> aborts and returns 502 friendly", async () => {
  const hang = (_u, init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => {
        const e = new Error("aborted"); e.name = "AbortError"; reject(e);
      });
    });
  logs.length = 0;
  const r = await run({ email: "a@b.co" }, mockFetch(hang), { timeoutMs: 30 });
  assert.deepEqual(r, { status: 502, body: { error: lib.MSG_GENERIC_ERROR } });
  assert.ok(logs.includes("beehiiv request timed out"));
});

test("missing env -> 503 + 'beehiiv not configured' log, no fetch", async () => {
  logs.length = 0;
  const f = mockFetch();
  const r = await lib.handleSubscribe({ email: "a@b.co" }, { env: {}, fetchImpl: f, log });
  assert.deepEqual(r, { status: 503, body: { error: lib.MSG_GENERIC_ERROR } });
  assert.deepEqual(logs, ["beehiiv not configured"]);
  assert.equal(f.calls.length, 0);
});

test("custom BEEHIIV_PUBLICATION_ID is used", async () => {
  const f = mockFetch(res(200, {}));
  await lib.handleSubscribe({ email: "a@b.co" }, { env: { ...ENV, BEEHIIV_PUBLICATION_ID: "pub_other" }, fetchImpl: f, log });
  assert.ok(f.calls[0].url.includes("/publications/pub_other/"));
});

test("honeypot filled -> silent success, no upstream call", async () => {
  const f = mockFetch();
  logs.length = 0;
  const r = await run({ email: "bot@spam.com", location: "homepage_box", gh_hp_ref: "http://spam" }, f);
  assert.deepEqual(r, { status: 200, body: { success: true } });
  assert.equal(f.calls.length, 0);
  assert.equal(lib.HONEYPOT_FIELD, "gh_hp_ref");
  assert.deepEqual(logs, ["honeypot_hit location=homepage_box"]);
  // old field name is no longer the trap (normal flow proceeds)
  const f3 = mockFetch(res(200, {}));
  await run({ email: "a@b.co", company_website: "x" }, f3);
  assert.equal(f3.calls.length, 1);
  // honeypot even with invalid email still looks like success to the bot
  const r2 = await run({ email: "junk", gh_hp_ref: "x" }, mockFetch());
  assert.equal(r2.status, 200);
});

test("UTM whitelist, truncation, control-char stripping", async () => {
  const f = mockFetch(res(404, {}), res(201, {}));
  await run(
    {
      email: "a@b.co",
      location: "subscribe_page",
      utm: {
        utm_source: "facebook\u0000\n",
        utm_medium: "x".repeat(150),
        utm_campaign: "  winter  ",
        utm_evil: "nope",
        gclid: "nope",
      },
    },
    f
  );
  const body = JSON.parse(f.calls[1].init.body);
  assert.equal(body.utm_source, "facebook");
  assert.equal(body.utm_medium, "x".repeat(100));
  assert.equal(body.utm_campaign, "winter");
  assert.ok(!JSON.stringify(body).includes("nope"));
  assert.deepEqual(lib.normalizeUtm({ utm_source: "s", utm_content: "c", utm_term: "t", foo: "bar" }), { utm_source: "s" });
});

test("utm_content / utm_term are not collected or sent", async () => {
  const f = mockFetch(res(404, {}), res(201, {}));
  await run({ email: "a@b.co", utm: { utm_content: "CONTENTX", utm_term: "TERMX" }, utm_content: "CONTENTX" }, f);
  const sent = f.calls[1].init.body;
  assert.ok(!sent.includes("CONTENTX") && !sent.includes("TERMX"));
  assert.ok(!sent.includes("utm_content") && !sent.includes("utm_term"));
  assert.deepEqual([...lib.UTM_KEYS], ["utm_source", "utm_medium", "utm_campaign"]);
});

test("location whitelist -> unknown falls back to global_footer", async () => {
  const f = mockFetch(res(404, {}), res(201, {}));
  await run({ email: "a@b.co", location: "fb_lead_ad" }, f);
  const body = JSON.parse(f.calls[1].init.body);
  assert.equal(body.utm_campaign, "global_footer");
  assert.deepEqual(body.custom_fields.find((c) => c.name === "source"), { name: "source", value: "website_global_footer" });
  for (const loc of ["global_footer", "homepage_box", "subscribe_page"]) assert.equal(lib.normalizeLocation(loc), loc);
});

test("names trimmed to 60 chars; omitted when empty", async () => {
  const f = mockFetch(res(404, {}), res(201, {}));
  await run({ email: "a@b.co", firstName: "A".repeat(80), lastName: "   " }, f);
  const body = JSON.parse(f.calls[1].init.body);
  assert.equal(body.custom_fields[0].value, "A".repeat(60));
  assert.ok(!body.custom_fields.some((c) => c.name === "last_name"));
});

// ---------------- save-answers ----------------

const evt = (obj) => ({ httpMethod: "POST", body: JSON.stringify(obj) });
const sa = (obj, fetchImpl, extra = {}) =>
  saveAnswers._handler(evt(obj), { env: ENV, fetchImpl, log, ...extra });

test("save-answers: existing subscriber -> PATCH only whitelisted fields", async () => {
  const f = mockFetch(res(200, { data: { id: "sub_abc" } }), res(200, { data: {} }));
  const r = await sa({ email: "A@B.co", region: "Latin America", intent: 1 }, f);
  assert.equal(r.statusCode, 200);
  assert.deepEqual(JSON.parse(r.body), { ok: true });
  assert.equal(f.calls[0].init.method, "GET");
  assert.ok(f.calls[0].url.endsWith("/subscriptions/by_email/a%40b.co"));
  assert.equal(f.calls[1].init.method, "PATCH");
  assert.ok(f.calls[1].url.endsWith("/subscriptions/sub_abc"));
  assert.deepEqual(JSON.parse(f.calls[1].init.body), {
    custom_fields: [
      { name: "preferred_regions", value: ["Latin America"] },
      { name: "retirement_timeline", value: ["Exploring only"] },
    ],
  });
});

test("save-answers: unknown subscriber (404) -> never creates", async () => {
  const f = mockFetch(res(404, {}));
  const r = await sa({ email: "new@b.co", region: "Europe", intent: 4 }, f);
  assert.equal(r.statusCode, 200);
  assert.deepEqual(JSON.parse(r.body), { ok: true });
  assert.equal(f.calls.length, 1);
  assert.ok(!f.calls.some((c) => c.init.method === "POST"));
});

test("save-answers: region/intent mapping drops non-matching values", () => {
  assert.deepEqual(saveAnswers._buildCustomFields({ region: "Islands & beaches", intent: 2 }), []);
  assert.deepEqual(saveAnswers._buildCustomFields({ region: "Everywhere", intent: 3 }), []);
  assert.deepEqual(saveAnswers._buildCustomFields({ region: "europe", intent: "4" }), []);
  assert.deepEqual(saveAnswers._buildCustomFields({ region: "Southeast Asia" }), [
    { name: "preferred_regions", value: ["Southeast Asia"] },
  ]);
});

test("save-answers: nothing to save -> 200 ok, no upstream call", async () => {
  const f = mockFetch();
  const r = await sa({ email: "a@b.co", region: "Everywhere", intent: 3 }, f);
  assert.deepEqual(JSON.parse(r.body), { ok: true });
  assert.equal(f.calls.length, 0);
});

test("save-answers: errors/timeouts/missing env/bad input all return 200 without upstream bodies or key", async () => {
  const hang = (_u, init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => { const e = new Error("a"); e.name = "AbortError"; rej(e); }));
  const cases = [
    [{ email: "a@b.co", region: "Europe" }, mockFetch(res(500, "UPSTREAM " + KEY))],
    [{ email: "a@b.co", region: "Europe" }, mockFetch(res(429, "UPSTREAM"))],
    [{ email: "a@b.co", region: "Europe" }, mockFetch(res(200, { data: { id: "s" } }), res(400, "UPSTREAM"))],
    [{ email: "a@b.co", region: "Europe" }, mockFetch(() => { throw new TypeError("UPSTREAM"); })],
    [{ email: "a@b.co", region: "Europe" }, mockFetch(hang)],
    [{ email: "", region: "Europe" }, mockFetch()],
    [{ email: "bad", region: "Europe" }, mockFetch()],
  ];
  for (const [body, f] of cases) {
    const r = await sa(body, f, { timeoutMs: 30 });
    assert.equal(r.statusCode, 200);
    assert.deepEqual(JSON.parse(r.body), { ok: true });
    assert.ok(!r.body.includes("UPSTREAM"));
    assert.ok(!r.body.includes(KEY));
  }
  logs.length = 0;
  const f = mockFetch();
  const r = await saveAnswers._handler(evt({ email: "a@b.co", region: "Europe" }), { env: {}, fetchImpl: f, log });
  assert.equal(r.statusCode, 200);
  assert.equal(f.calls.length, 0);
  assert.deepEqual(logs, ["beehiiv not configured"]);
  const bad = await saveAnswers._handler({ httpMethod: "POST", body: "{not json" }, { env: ENV, fetchImpl: mockFetch(), log });
  assert.equal(bad.statusCode, 200);
  const get = await saveAnswers._handler({ httpMethod: "GET" }, { env: ENV, fetchImpl: mockFetch(), log });
  assert.equal(get.statusCode, 405);
});

test("save-answers: identical response for subscribed vs unknown vs error (no membership oracle)", async () => {
  logs.length = 0;
  const body = { email: "who@b.co", region: "Europe", intent: 1 };
  const found = await sa(body, mockFetch(res(200, { data: { id: "s1" } }), res(200, {})));
  const missing = await sa(body, mockFetch(res(404, {})));
  const failed = await sa(body, mockFetch(res(500, "x")));
  const patchFail = await sa(body, mockFetch(res(200, { data: { id: "s1" } }), res(400, "x")));
  const noId = await sa(body, mockFetch(res(200, { data: {} })));
  const invalid = await sa({ ...body, email: "bad" }, mockFetch());
  const badJson = await saveAnswers._handler({ httpMethod: "POST", body: "{x" }, { env: ENV, fetchImpl: mockFetch(), log });
  const noEnv = await saveAnswers._handler(evt(body), { env: {}, fetchImpl: mockFetch(), log });
  for (const r of [missing, failed, patchFail, noId, invalid, badJson, noEnv]) {
    assert.equal(r.statusCode, found.statusCode);
    assert.equal(r.body, found.body);
    assert.deepEqual(r.headers, found.headers);
  }
  assert.ok(!logs.join("\n").includes("who@b.co"), "email must not be logged");
});
