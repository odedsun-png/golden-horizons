// src/lib/signup-attribution.ts
// Client-safe helper: reads UTM params from the current page URL so signup
// forms can pass them to /api/subscribe. The server re-validates everything.

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

export function getPageUtm(): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof window === "undefined") return out;
  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of UTM_KEYS) {
      const v = params.get(key);
      if (v) out[key] = v.slice(0, 100);
    }
  } catch {
    // ignore malformed URLs
  }
  return out;
}

export function getHoneypotValue(form: HTMLFormElement): string {
  const v = new FormData(form).get("company_website");
  return typeof v === "string" ? v : "";
}
