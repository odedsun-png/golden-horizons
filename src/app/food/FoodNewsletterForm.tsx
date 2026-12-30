"use client";

import { useState } from "react";
import styles from "./Food.module.css";

export default function FoodNewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setError("");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "food" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatus("success");
        window.fbq?.("track", "Subscribe", { value: 0, currency: "USD" });
        return;
      }
      setError(data.error || "Something went wrong. Please try again.");
    } catch {
      setError("Network error. Please check your connection and try again.");
    }
    setStatus("idle");
  }

  if (status === "success") {
    return (
      <p className={styles.newsletterSub} role="status">
        ✓ You&rsquo;re in. Check your inbox for your free guide.
      </p>
    );
  }

  return (
    <>
      <form className={styles.newsletterForm} onSubmit={handleSubmit}>
        <label
          htmlFor="newsletter-email"
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
          }}
        >
          Email address
        </label>
        <input
          id="newsletter-email"
          type="email"
          name="email"
          autoComplete="email"
          required
          placeholder="Enter your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={styles.newsletterInput}
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className={styles.newsletterBtn}
        >
          {status === "loading" ? "Sending…" : "Subscribe Free"}
        </button>
      </form>
      {error && (
        <p className={styles.newsletterSub} role="alert">
          {error}
        </p>
      )}
    </>
  );
}
