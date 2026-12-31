// Affiliate box shown inside non-food articles. Added at render time, so the
// markdown files and the Make.com pipeline that writes them never change.

const AFFILIATE_URL = "https://www.squaremouth.com/?aid=24136";

export const AFFILIATE_BOX_EVENT = "article_travel_insurance_click";

const BOX_HTML = `<aside class="aff-box" aria-label="Affiliate offer">
<div class="aff-label">Affiliate Partner</div>
<div class="aff-title">Thinking of visiting first?</div>
<p>Compare travel insurance options for canceled flights, medical care, and emergencies abroad before you book.</p>
<a class="aff-btn" href="${AFFILIATE_URL}" target="_blank" rel="nofollow sponsored noopener" data-analytics-event="${AFFILIATE_BOX_EVENT}">Compare Plans on Squaremouth</a>
<p class="aff-note">Golden Horizons may earn a commission if you buy through this link, at no extra cost to you. We do not recommend a specific policy. <a href="/affiliate-disclosure">Affiliate Disclosure</a></p>
</aside>`;

/** Places the box before the third section heading, or at the end if there is none. */
export function addAffiliateBox(contentHtml: string, category: string): string {
  if (category.trim().toLowerCase() === "food") return contentHtml;

  let position = -1;
  for (let heading = 0; heading < 3; heading++) {
    position = contentHtml.indexOf("<h2", position + 1);
    if (position === -1) return `${contentHtml}\n${BOX_HTML}`;
  }

  return `${contentHtml.slice(0, position)}${BOX_HTML}\n${contentHtml.slice(position)}`;
}
