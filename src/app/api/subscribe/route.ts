// src/app/api/subscribe/route.ts
// Every signup form on the site posts here. New subscribers go to beehiiv, where
// the "Website Signup Welcome" automation (trigger: signup) sends the free guide
// and marks them ready for the daily newsletter.
import { NextRequest, NextResponse } from "next/server";

const BEEHIIV_PUBLICATION_ID = "pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TRY_AGAIN = "We could not sign you up just now. Please try again.";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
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
    const res = await fetch(
      `https://api.beehiiv.com/v2/publications/${BEEHIIV_PUBLICATION_ID}/subscriptions`,
      {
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
      }
    );

    if (res.ok) {
      return NextResponse.json({ success: true });
    }
    console.error("beehiiv error:", res.status, await res.text());
  } catch (err) {
    console.error("beehiiv unreachable:", err);
  }

  return NextResponse.json({ error: TRY_AGAIN }, { status: 502 });
}
