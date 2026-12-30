"use client";

import { useEffect, useRef } from "react";
import { BEEHIIV_FORM_ID, BEEHIIV_HOSTED_URL } from "@/lib/subscribe";

type BeehiivWindow = Window & {
  __bhv_embeds?: Record<string, { destroy: () => void } | undefined>;
};

// beehiiv's own embed: the script draws the form right after itself. It is added
// by hand so the form also appears when a reader moves between pages.
export default function BeehiivForm({ linkColor = "#4a3f2f" }: { linkColor?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://subscribe-forms.beehiiv.com/v3/loader.js";
    script.setAttribute("data-beehiiv-form", BEEHIIV_FORM_ID);
    el.appendChild(script);
    return () => {
      (window as BeehiivWindow).__bhv_embeds?.[BEEHIIV_FORM_ID]?.destroy();
      el.replaceChildren();
    };
  }, []);

  return (
    <div style={{ width: "100%" }}>
      <div ref={box} style={{ minHeight: 230 }} />
      <p style={{ margin: "8px 0 0", fontSize: 13, textAlign: "center", color: linkColor }}>
        Don&rsquo;t see the form?{" "}
        <a href={BEEHIIV_HOSTED_URL} style={{ color: linkColor, textDecoration: "underline" }}>
          Sign up here
        </a>
      </p>
    </div>
  );
}
