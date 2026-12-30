// src/components/SubscribeBox.tsx
import { SUBSCRIBE_URL } from "@/lib/subscribe";

interface SubscribeBoxProps {
  variant?: "sidebar" | "inline";
}

export default function SubscribeBox({
  variant = "sidebar",
}: SubscribeBoxProps) {
  const isSidebar = variant === "sidebar";

  const bonusItems = [
    "Monthly costs for 5 destinations",
    "Visa options and difficulty",
    "Healthcare costs and comparison",
    "Typical rents in each place",
    "8-step planning checklist",
  ];

  return (
    <>
      <section
        className={[
          "overflow-hidden border-2 border-[#2d2416] bg-[#faf5e9]",
          isSidebar ? "" : "my-0",
        ].join(" ")}
      >
        <div
          className={[
            "grid gap-0",
            isSidebar
              ? "grid-cols-1"
              : "grid-cols-1 md:grid-cols-[1.18fr_0.82fr]",
          ].join(" ")}
        >
          {/* LEFT SIDE */}
          <div
            className={[
              "bg-[#faf5e9]",
              isSidebar ? "p-5" : "px-5 py-8 md:px-7 md:py-7",
            ].join(" ")}
          >
            <div className="mx-auto mb-3 h-[2px] w-14 bg-[#a68d5c]" />

            <p
              className={[
                "text-center uppercase tracking-[0.18em] text-[#8b6914]",
                isSidebar ? "mb-2 text-[9px]" : "mb-2 text-[10px]",
              ].join(" ")}
              style={{ fontFamily: "var(--font-garamond), Georgia, serif" }}
            >
              Free Guide + Daily Story
            </p>

            <h3
              className={[
                "text-center leading-tight text-[#1e1408]",
                isSidebar ? "mb-3 text-xl" : "mb-3 text-[34px]",
              ].join(" ")}
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Find your next chapter
              <br />
              before you choose a country.
            </h3>

            <p
              className={[
                "mx-auto text-center leading-relaxed text-[#4a3f2f]",
                isSidebar
                  ? "mb-4 text-sm"
                  : "mb-4 max-w-[640px] text-sm md:text-[15px]",
              ].join(" ")}
              style={{ fontFamily: "var(--font-garamond), Georgia, serif" }}
            >
              Get one real retirement-abroad story every morning — plus a free
              starter kit to compare costs, visas, healthcare, housing, and
              lifestyle before you move.
            </p>

            <a
              href={SUBSCRIBE_URL}
              className={[
                "block w-full border-2 border-[#2d2416] bg-[#2d2416] text-center uppercase tracking-[0.1em] text-[#faf5e9] no-underline transition-colors hover:border-[#1e1408] hover:bg-[#1e1408]",
                isSidebar
                  ? "px-4 py-2.5 text-xs"
                  : "px-6 py-5 text-base font-bold md:px-5 md:py-3 md:text-xs md:font-normal",
              ].join(" ")}
              style={{ fontFamily: "var(--font-playfair), Georgia, serif" }}
            >
              Get the Free Starter Kit →
            </a>

            <p
              className={[
                "mt-3 text-center text-[#6b5d47]",
                isSidebar ? "text-[10px]" : "text-xs md:text-[11px]",
              ].join(" ")}
              style={{ fontFamily: "var(--font-garamond), Georgia, serif" }}
            >
              ◆ New stories published every morning ◆
            </p>
          </div>

          {/* RIGHT SIDE */}
          {!isSidebar && (
            <aside className="relative overflow-hidden border-t-2 border-[#2d2416] md:border-l-2 md:border-t-0">
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{
                  backgroundImage:
                    "url('https://images.pexels.com/photos/1450353/pexels-photo-1450353.jpeg?auto=compress&cs=tinysrgb&w=1200')",
                }}
              />
              <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(10,40,56,0.58),rgba(6,32,46,0.78),rgba(4,22,34,0.88))]" />

              <div className="relative z-10 flex h-full items-center p-5 md:p-7">
                <div className="w-full">
                  <p
                    className="mb-3 text-center text-[10px] uppercase tracking-[0.18em] text-[#f3dfab]"
                    style={{
                      fontFamily: "var(--font-playfair), Georgia, serif",
                    }}
                  >
                    Free Reader Bonus
                  </p>

                  <h4
                    className="mb-4 text-center text-[20px] leading-tight text-white md:text-[22px]"
                    style={{
                      fontFamily: "var(--font-playfair), Georgia, serif",
                    }}
                  >
                    Retirement Abroad Starter Kit
                  </h4>

                  <div className="space-y-2.5">
                    {bonusItems.map((item) => (
                      <div key={item} className="flex items-start gap-2.5">
                        <span className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#f3dfab]" />
                        <p
                          className="text-[15px] leading-snug text-white"
                          style={{
                            fontFamily: "var(--font-garamond), Georgia, serif",
                          }}
                        >
                          {item}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p
                    className="mt-5 text-center text-[11px] uppercase tracking-[0.12em] text-[#f3dfab]"
                    style={{
                      fontFamily: "var(--font-playfair), Georgia, serif",
                    }}
                  >
                    Delivered instantly when you subscribe
                  </p>
                </div>
              </div>
            </aside>
          )}
        </div>
      </section>
    </>
  );
}
