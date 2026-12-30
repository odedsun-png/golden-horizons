// src/app/api/subscribe/route.ts
// Every signup form on the site posts here. New subscribers go to beehiiv, where
// the "Website Signup Welcome" automation (trigger: signup) sends the free guide
// and marks them ready for the daily newsletter.
import { NextRequest, NextResponse } from "next/server";

const BEEHIIV_PUBLICATION_ID = "pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154";
const PUBLICATION_URL = `https://api.beehiiv.com/v2/publications/${BEEHIIV_PUBLICATION_ID}`;
const SUBSCRIPTIONS_URL = `${PUBLICATION_URL}/subscriptions`;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TRY_AGAIN = "We could not sign you up just now. Please try again.";
const REJECTED =
  "That address could not be added. Please check it for typos or use a different email address.";
const STILL_CHECKING =
  "Your address is still being checked. If the guide has not arrived in 10 minutes, please try again.";

// beehiiv answers a signup before it has finished checking the address, so its
// first reply is often "validating". We look again a few times before answering.
const STATUS_CHECKS = 4;
const STATUS_CHECK_DELAY_MS = 1500;
const REQUEST_TIMEOUT_MS = 8000;
const CHECK_TIMEOUT_MS = 3000;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

async function settledStatus(
  apiKey: string,
  id: string,
  firstStatus: string
): Promise<string> {
  let status = firstStatus;
  for (let i = 0; i < STATUS_CHECKS && id && status === "validating"; i++) {
    await new Promise((resolve) => setTimeout(resolve, STATUS_CHECK_DELAY_MS));
    try {
      const res = await fetch(`${SUBSCRIPTIONS_URL}/${id}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      });
      if (res.ok) status = text((await res.json())?.data?.status) || status;
      else console.error("beehiiv status check failed:", res.status);
    } catch (err) {
      console.error("beehiiv status check unreachable:", err);
    }
  }
  return status;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = text(body?.email);

  if (!EMAIL_PATTERN.test(email)) {
    return NextResponse.json({ error: "Valid email required" }, { status: 400 });
  }

  const apiKey = process.env.BEEHIIV_API_KEY;
  if (!apiKey) {
    console.error("Signup failed: BEEHIIV_API_KEY is not set");
    return NextResponse.json({ error: TRY_AGAIN }, { status: 500 });
  }

  const customFields = [
    { name: "First Name", value: text(body.firstName) },
    { name: "Last Name", value: text(body.lastName) },
  ].filter((field) => field.value);

  try {
    const res = await fetch(SUBSCRIPTIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        // Filling in the form is a fresh opt-in, even after an unsubscribe.
        reactivate_existing: true,
        utm_source: "golden-horizons.org",
        utm_medium: "website",
        utm_campaign: text(body.source) || "site",
        custom_fields: customFields,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.ok) {
      const created = await res.json().catch(() => null);
      const id = text(created?.data?.id);
      const status = await settledStatus(apiKey, id, text(created?.data?.status));

      // Only "active" people receive the guide and the newsletter, so only
      // "active" counts as signed up. The id is safe to log; the email is not.
      if (status === "active") return NextResponse.json({ success: true });
      console.error("beehiiv did not activate signup:", id, status || "no status");
      return status === "invalid"
        ? NextResponse.json({ error: REJECTED }, { status: 422 })
        : NextResponse.json({ error: STILL_CHECKING }, { status: 202 });
    }
    console.error("beehiiv error:", res.status, await res.text());
  } catch (err) {
    console.error("beehiiv unreachable:", err);
  }

  return NextResponse.json({ error: TRY_AGAIN }, { status: 502 });
}

export const dynamic = "force-dynamic";

// Health check: open /api/subscribe in a browser to see whether signups can
// reach beehiiv. It adds nobody and never shows the key.
export async function GET() {
  const notReady = (reason: string) =>
    NextResponse.json({ ready: false, reason }, { status: 503 });

  const apiKey = process.env.BEEHIIV_API_KEY;
  if (!apiKey) return notReady("key not set");
  try {
    const res = await fetch(PUBLICATION_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return res.ok
      ? NextResponse.json({ ready: true })
      : notReady(`beehiiv replied ${res.status}`);
  } catch {
    return notReady("beehiiv unreachable");
  }
}
