// src/lib/beehiiv.ts
// SERVER-ONLY. Never import this file from a "use client" component.
// Reads BEEHIIV_API_KEY from process.env (never NEXT_PUBLIC_). The key is
// never logged and upstream response bodies are never returned to the browser.
//
// Pure logic (no Next.js imports) so it can be unit-tested with plain Node:
// see tests/beehiiv-subscribe.test.mjs.

export const BEEHIIV_API_BASE = "https://api.beehiiv.com/v2";
export const DEFAULT_PUBLICATION_ID = "pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154";
export const REQUEST_TIMEOUT_MS = 8000;
export const SITE_HOST = "golden-horizons.org";

export const SIGNUP_LOCATIONS = [
  "global_footer",
  "homepage_box",
  "subscribe_page",
] as const;
export type SignupLocation = (typeof SIGNUP_LOCATIONS)[number];

// Only fields confirmed on beehiiv's create-subscription endpoint.
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type UtmParams = Partial<Record<UtmKey, string>>;

export const HONEYPOT_FIELD = "gh_hp_ref";

export const MSG_INVALID_EMAIL = "Valid email required";
export const MSG_GENERIC_ERROR = "Something went wrong. Please try again.";

const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 60;
const MAX_UTM_LENGTH = 100;

// Pragmatic email check: local@domain.tld, no spaces, sane characters.
const EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/g;

export function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(CONTROL_CHARS_RE, "").trim().slice(0, max).trim();
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (!email || email.length > MAX_EMAIL_LENGTH) return null;
  if (!EMAIL_RE.test(email)) return null;
  if (email.includes("..")) return null;
  return email;
}

export function normalizeLocation(raw: unknown): SignupLocation {
  return typeof raw === "string" &&
    (SIGNUP_LOCATIONS as readonly string[]).includes(raw)
    ? (raw as SignupLocation)
    : "global_footer";
}

export function normalizeUtm(raw: unknown): UtmParams {
  const out: UtmParams = {};
  if (!raw || typeof raw !== "object") return out;
  const src = raw as Record<string, unknown>;
  for (const key of UTM_KEYS) {
    const v = cleanText(src[key], MAX_UTM_LENGTH);
    if (v) out[key] = v;
  }
  return out;
}

export interface SignupInput {
  email: string;
  firstName: string;
  lastName: string;
  location: SignupLocation;
  utm: UtmParams;
}

export type ParsedSignup =
  | { ok: true; honeypot: boolean; input: SignupInput }
  | { ok: false; honeypot: boolean };

export function parseSignupBody(body: unknown): ParsedSignup {
  const b =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const honeypot = cleanText(b[HONEYPOT_FIELD], 200) !== "";
  const email = normalizeEmail(b.email);
  if (!email) return { ok: false, honeypot };
  // UTM params may arrive nested under `utm` or at the top level.
  const utm = normalizeUtm(
    b.utm && typeof b.utm === "object" ? b.utm : b
  );
  return {
    ok: true,
    honeypot,
    input: {
      email,
      firstName: cleanText(b.firstName, MAX_NAME_LENGTH),
      lastName: cleanText(b.lastName, MAX_NAME_LENGTH),
      location: normalizeLocation(b.location),
      utm,
    },
  };
}

export interface CustomField {
  name: string;
  value: string | string[];
}

export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

export function buildCreateSubscriptionBody(input: SignupInput, now: Date) {
  const custom_fields: CustomField[] = [];
  if (input.firstName) custom_fields.push({ name: "first_name", value: input.firstName });
  if (input.lastName) custom_fields.push({ name: "last_name", value: input.lastName });
  custom_fields.push({ name: "source", value: `website_${input.location}` });
  custom_fields.push({ name: "signup_date", value: formatDate(now) });

  return {
    email: input.email,
    // Never resubscribe someone who unsubscribed.
    reactivate_existing: false,
    // The beehiiv automation "GH — Website Signup Welcome (guide)" sends the
    // welcome guide; avoid a double welcome.
    send_welcome_email: false,
    utm_source: input.utm.utm_source || SITE_HOST,
    utm_medium: input.utm.utm_medium || "website",
    utm_campaign: input.utm.utm_campaign || input.location,
    referring_site: SITE_HOST,
    custom_fields,
  };
}

export interface BeehiivEnv {
  BEEHIIV_API_KEY?: string;
  BEEHIIV_PUBLICATION_ID?: string;
}

export interface HandlerResult {
  status: number;
  body: { success: true } | { error: string };
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface HandlerDeps {
  env: BeehiivEnv;
  fetchImpl?: FetchLike;
  now?: Date;
  timeoutMs?: number;
  log?: (msg: string) => void;
}

const SUCCESS: HandlerResult = { status: 200, body: { success: true } };
const INVALID: HandlerResult = { status: 400, body: { error: MSG_INVALID_EMAIL } };
const UPSTREAM_FAIL: HandlerResult = { status: 502, body: { error: MSG_GENERIC_ERROR } };
const NOT_CONFIGURED: HandlerResult = { status: 503, body: { error: MSG_GENERIC_ERROR } };

// Field names only (never values) from an upstream error body, for logs.
export function errorKeys(text: string): string {
  try {
    const parsed: unknown = JSON.parse(text);
    const keys = new Set<string>();
    const visit = (v: unknown, depth: number) => {
      if (depth > 3 || !v || typeof v !== "object") return;
      if (Array.isArray(v)) {
        v.forEach((x) => visit(x, depth + 1));
        return;
      }
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        if (/^[A-Za-z0-9_]{1,40}$/.test(k)) keys.add(k);
        visit(val, depth + 1);
      }
    };
    visit(parsed, 0);
    return keys.size ? Array.from(keys).sort().join(",") : "none";
  } catch {
    return "unparseable";
  }
}

function looksLikeExisting(text: string): boolean {
  return /already|exist|duplicate/i.test(text);
}

/**
 * Subscribe a website visitor to beehiiv.
 * Existing subscribers (active OR unsubscribed) are left untouched and the
 * visitor sees the normal success message, so we never reveal membership,
 * never reactivate an unsubscribe, and never overwrite custom fields such as
 * `source` (fb_lead_ad) or `gh_interest` set by other channels.
 */
export async function handleSubscribe(
  body: unknown,
  deps: HandlerDeps
): Promise<HandlerResult> {
  const log = deps.log ?? ((m: string) => console.error(m));
  const parsed = parseSignupBody(body);

  // Honeypot filled: pretend success, do nothing.
  if (parsed.honeypot) {
    const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    log(`honeypot_hit location=${normalizeLocation(b.location)}`);
    return SUCCESS;
  }
  if (!parsed.ok) return INVALID;

  const apiKey = (deps.env.BEEHIIV_API_KEY || "").trim();
  const pubId = (deps.env.BEEHIIV_PUBLICATION_ID || "").trim() || DEFAULT_PUBLICATION_ID;
  if (!apiKey) {
    log("beehiiv not configured");
    return NOT_CONFIGURED;
  }

  const fetchImpl: FetchLike = deps.fetchImpl ?? ((u, i) => fetch(u, i));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const base = `${BEEHIIV_API_BASE}/publications/${encodeURIComponent(pubId)}/subscriptions`;

  try {
    // 1) Does this email already exist in the publication?
    const lookup = await fetchImpl(
      `${base}/by_email/${encodeURIComponent(parsed.input.email)}`,
      { method: "GET", headers, signal: controller.signal }
    );
    if (lookup.ok) return SUCCESS; // existing (any status) -> silent success
    if (lookup.status !== 404) {
      log(`beehiiv lookup failed: status ${lookup.status}`);
      return UPSTREAM_FAIL;
    }

    // 2) New subscriber -> create.
    const res = await fetchImpl(base, {
      method: "POST",
      headers,
      body: JSON.stringify(
        buildCreateSubscriptionBody(parsed.input, deps.now ?? new Date())
      ),
      signal: controller.signal,
    });
    if (res.ok) return SUCCESS;

    const text = await res.text().catch(() => "");
    if (res.status === 409 || (res.status === 400 && looksLikeExisting(text))) {
      return SUCCESS;
    }
    if (res.status === 400 || res.status === 422) {
      log(`beehiiv rejected subscription: status ${res.status} keys=${errorKeys(text)}`);
      return /email/i.test(text) ? INVALID : UPSTREAM_FAIL;
    }
    log(`beehiiv subscribe failed: status ${res.status}`);
    return UPSTREAM_FAIL;
  } catch (e) {
    const aborted = (e as { name?: string } | null)?.name === "AbortError";
    log(aborted ? "beehiiv request timed out" : "beehiiv network error");
    return UPSTREAM_FAIL;
  } finally {
    clearTimeout(timer);
  }
}
