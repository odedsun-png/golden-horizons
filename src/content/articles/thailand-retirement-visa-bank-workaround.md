Yes, build the reusable data engine. Make these changes first. I'm not running a multi-day test, so the publish gate and rollback file from the earlier prompt still apply.

STOP NOW
Pause every automated read of Numbeo pages in all scenarios until I tell you otherwise. Numbeo's terms prohibit scraping or crawling without prior written permission, and I have not asked for it yet. Do not use Numbeo as a source in the Comparison scenario. Do not delete Numbeo rows already in the sheet, but mark them "Numbeo, not permitted for new runs".

CHANGES TO THE DESIGN

1. SAME METHOD ON BOTH SIDES, NOT "OFFICIAL FIRST"
- Official wins only when both sides have an official figure of the same kind.
- Rent: for both cities, use the median of at least three dated listing quotes (with URLs) from one portal type per country, for a one-bedroom outside the center and in the center. HUD Fair Market Rent is a cross-check only, not the rent figure, because it is a regulatory percentile and not a market median.
- Groceries: the fixed basket (same items, same quantities) priced from the best same-level source for each side. If the two sides come from different publishers, show it on the basis line.
- If a line cannot be put on the same basis, say so in the article and lower the evidence-confidence label. Never silently mix.

2. GEOGRAPHY FIELD
- Every stored price has a geography level (city, metro, state, country).
- Compare at the same level. If the levels differ, print a visible label in the article and cap that line's confidence at LOW. Example: BLS regional grocery prices vs a Colombian national price office.

3. UTILITIES BUNDLE
- Utilities means: electricity at a fixed monthly use, heating fuel or gas where heating is normally needed, water and garbage, and internet. Electricity alone is not allowed.
- Heating and cooling stay inside Utilities. They are not a separate line.

4. SOURCE-AGNOSTIC TABLES
- GH_PRICE_TABLE gets a "provider" column. Tier order: Numbeo (only if I give written permission), official statistics, open data, then a published market figure.
- Every value stores: source, source type, exact quote, unit, date, geography level, and provider.
- Rows go out of date after 90 days. Rules rows in the country facts table keep their review_by dates.

5. SANITY BANDS
- Compare each city's totals with free World Bank price-level data (CC BY 4.0) and flag any line that is outside a reasonable band for the country. Flag for review. Don't replace the figure.

6. REVIEW ONLY WHAT FAILS
- Rows that pass every automated check are auto-approved. Rows that fail go to "Needs Review", and I review only those. Do not make me approve every new city.

7. EXPLICIT QUALITY LABEL
- Each article prints a one-line basis statement (what each cost line measured on each side) and an evidence-confidence label (HIGH / MODERATE / LOW). It is fine for an article to land at 8/10 if it says so honestly.

8. CREDITS
- Do not claim "well below 307 credits" until you have measured it. Report credits per run for a city's first use and for reuse separately.

OPEN PRICES
- Use only as a grocery cross-check, never as the main source. Its data is under the ODbL, which is share-alike, so keep any derived data internal.

WHAT I DID NOT VERIFY (check these before you rely on them)
BLS average prices, EIA, HUD, DANE, PROFECO, WFP coverage, Zyla Labs, and the "about $250 a month" Numbeo plan price. For each source, confirm that it is open, current, and licensed for commercial use before you add it to the table.

PHASE 1 (audit only, wait for my "go")
Give me:
- The Comparison module map, and which modules currently read Numbeo.
- The two new sheet tabs (country facts, city prices) with columns.
- The two builder scenarios and which existing modules they reuse.
- The rollback file name.
- Credits per run before the change.
