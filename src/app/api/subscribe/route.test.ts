// Run with: bun test
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "./route";

const realFetch = globalThis.fetch;
const realError = console.error;
let calls: { url: string; init: RequestInit }[] = [];

function beehiivReplies(status: number, body: unknown = {}) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status });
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
  process.env.BEEHIIV_API_KEY = "test-key";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

test("adds the person to the beehiiv publication", async () => {
  beehiivReplies(201, { data: { id: "sub_1" } });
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
