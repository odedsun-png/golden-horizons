// src/app/api/subscribe/route.ts
// Server-side newsletter signup -> beehiiv. Logic lives in src/lib/beehiiv.ts.
import { NextRequest, NextResponse } from "next/server";
import { handleSubscribe, MSG_INVALID_EMAIL } from "@/lib/beehiiv";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: MSG_INVALID_EMAIL }, { status: 400 });
  }

  const result = await handleSubscribe(body, {
    env: {
      BEEHIIV_API_KEY: process.env.BEEHIIV_API_KEY,
      BEEHIIV_PUBLICATION_ID: process.env.BEEHIIV_PUBLICATION_ID,
    },
  });

  return NextResponse.json(result.body, { status: result.status });
}
