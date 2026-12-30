// Run with: bun test
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";

const realFetch = globalThis.fetch;
const realError = console.error;
const realSetTimeout = globalThis.setTimeout;
let calls: { url: string; init: RequestInit }[] = [];

function beehiivReplies(status: number, body: unknown = {}) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
}

// First reply answers the signup, the rest answer the status checks.
// The last reply repeats.
function beehiivStatuses(...statuses: string[]) {
  let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const status = statuses[Math.min(i++, statuses.length - 1)];
    return new Response(JSON.stringify({ data: { id: "sub_1", status } }), {
      status: 200,
    });
  }) as typeof fetch;
}

function submit(body: unknown) {
  return POST(
    new NextRequest("https://golden-horizons.org/api/subscribe", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  calls = [];
  console.error = () => {};
  // Do not really wait between status checks.
  globalThis.setTimeout = ((fn: () => void) =>
    realSetTimeout(fn, 0)) as unknown as typeof setTimeout;
  process.env.BEEHIIV_API_KEY = "test-key";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
  globalThis.setTimeout = realSetTimeout;
});

test("adds the person to the beehiiv publication", async () => {
  beehiivStatuses("active");
  const res = await submit({
    email: " reader@example.com ",
    firstName: "Ann",
    source: "food",
  });

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: true });
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    "https://api.beehiiv.com/v2/publications/pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154/subscriptions"
  );
  assert.equal(
    new Headers(calls[0].init.headers).get("authorization"),
    "Bearer test-key"
  );
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    email: "reader@example.com",
    reactivate_existing: true,
    utm_source: "golden-horizons.org",
    utm_medium: "website",
    utm_campaign: "food",
    custom_fields: [{ name: "First Name", value: "Ann" }],
  });
});

test("sends no name fields when only an email is given", async () => {
  beehiivReplies(201);
  await submit({ email: "reader@example.com" });
  assert.deepEqual(JSON.parse(String(calls[0].init.body)).custom_fields, []);
});

test("rejects an invalid email without calling beehiiv", async () => {
  beehiivReplies(201);
  for (const email of ["", "no-at-sign", "a@b", 42, undefined]) {
    assert.equal((await submit({ email })).status, 400);
  }
  assert.equal(calls.length, 0);
});

test("rejects a body that is not JSON", async () => {
  beehiivReplies(201);
  assert.equal((await submit("oops")).status, 400);
});

test("reports failure, not success, when beehiiv refuses", async () => {
  beehiivReplies(401, { errors: [{ message: "secret detail" }] });
  const res = await submit({ email: "reader@example.com" });
  assert.equal(res.status, 502);
  assert.ok(!JSON.stringify(await res.json()).includes("secret detail"));
});

test("reports failure when beehiiv cannot be reached", async () => {
  globalThis.fetch = (async () => {
    throw new Error("network down");
  }) as unknown as typeof fetch;
  assert.equal((await submit({ email: "reader@example.com" })).status, 502);
});

test("reports failure when the API key is not configured", async () => {
  beehiivReplies(201);
  delete process.env.BEEHIIV_API_KEY;
  assert.equal((await submit({ email: "reader@example.com" })).status, 500);
  assert.equal(calls.length, 0);
});

test("waits for beehiiv to finish checking the address before reporting success", async () => {
  beehiivStatuses("validating", "validating", "active");
  const res = await submit({ email: "reader@example.com" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: true });
  assert.equal(calls.length, 3);
  assert.equal(
    calls[1].url,
    "https://api.beehiiv.com/v2/publications/pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154/subscriptions/sub_1"
  );
  assert.equal(
    new Headers(calls[1].init.headers).get("authorization"),
    "Bearer test-key"
  );
});

test("asks for another address when beehiiv rejects this one", async () => {
  beehiivStatuses("validating", "invalid");
  const res = await submit({ email: "reader@example.com" });
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(body.success, undefined);
  assert.match(body.error, /different email/);
});

test("does not claim success while beehiiv is still checking", async () => {
  beehiivStatuses("validating");
  const res = await submit({ email: "reader@example.com" });
  assert.equal(res.status, 202);
  const body = await res.json();
  assert.equal(body.success, undefined);
  assert.match(body.error, /still being checked/);
  assert.ok(calls.length > 1 && calls.length < 10);
});

test("does not claim success when beehiiv sends no status", async () => {
  beehiivReplies(200, {});
  const res = await submit({ email: "reader@example.com" });
  assert.equal((await res.json()).success, undefined);
});

test("does not claim success for a status that gets no newsletter", async () => {
  for (const status of ["pending", "inactive", "needs_attention", "paused"]) {
    beehiivStatuses(status);
    const res = await submit({ email: "reader@example.com" });
    assert.equal((await res.json()).success, undefined, status);
  }
});

test("a failed status check does not turn into success or a lost signup", async () => {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    if (calls.length > 1) throw new Error("network down");
    return new Response(
      JSON.stringify({ data: { id: "sub_1", status: "validating" } }),
      { status: 201 }
    );
  }) as typeof fetch;
  const res = await submit({ email: "reader@example.com" });
  assert.equal(res.status, 202);
});

test("health check says ready when beehiiv accepts the key", async () => {
  beehiivReplies(200, { data: { id: "pub", name: "private detail" } });
  const res = await GET();
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ready: true });
  assert.equal(
    calls[0].url,
    "https://api.beehiiv.com/v2/publications/pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154"
  );
});

test("health check says why signups would fail", async () => {
  beehiivReplies(401);
  let res = await GET();
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ready: false, reason: "beehiiv replied 401" });
  delete process.env.BEEHIIV_API_KEY;
  res = await GET();
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ready: false, reason: "key not set" });
});
