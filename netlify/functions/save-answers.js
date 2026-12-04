// Netlify function: saves the welcome-page answers (public/welcome-thanks.html)
// to an EXISTING beehiiv subscriber. It never creates or reactivates anyone.
//
// Env: BEEHIIV_API_KEY (required), BEEHIIV_PUBLICATION_ID (optional).
// Always answers 200 {ok:true} on every POST path (found, not found, error) so
// the response never reveals whether an email is subscribed; upstream bodies
// are never echoed, and neither the email nor the API key is logged.

var API_BASE = "https://api.beehiiv.com/v2";
var DEFAULT_PUBLICATION_ID = "pub_e7ca4fb8-9208-45ba-b22a-b59bc28ae154";
var TIMEOUT_MS = 8000;

var EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

// beehiiv `preferred_regions` options. A region is saved only on an exact match.
// (welcome-thanks.html also sends "Islands & beaches" and "Everywhere", which do
// not exactly match "Caribbean & Islands" / "Anywhere affordable", so they are dropped.)
var ALLOWED_REGIONS = [
  "Latin America",
  "Europe",
  "Southeast Asia",
  "Caribbean & Islands",
  "Anywhere affordable",
];

// welcome-thanks.html intent buttons:
//   1 "Just dreaming for now"            -> "Exploring only"
//   2 "I'd love to visit first"          -> no clear timeline match, dropped
//   3 "I'd try living somewhere a month" -> no clear timeline match, dropped
//   4 "Seriously researching a move"     -> no clear timeline match, dropped
var INTENT_TO_TIMELINE = { 1: "Exploring only" };

function json(statusCode, obj) {
  return {
    statusCode: statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(obj),
  };
}

function normalizeEmail(raw) {
  if (typeof raw !== "string") return null;
  var email = raw.trim().toLowerCase();
  if (!email || email.length > 254 || email.indexOf("..") !== -1) return null;
  return EMAIL_RE.test(email) ? email : null;
}

function buildCustomFields(data) {
  var fields = [];
  var region = typeof data.region === "string" ? data.region.trim() : "";
  if (ALLOWED_REGIONS.indexOf(region) !== -1) {
    fields.push({ name: "preferred_regions", value: [region] });
  }
  var intent = parseInt(data.intent, 10);
  var timeline = INTENT_TO_TIMELINE[intent];
  if (timeline) {
    fields.push({ name: "retirement_timeline", value: [timeline] });
  }
  return fields;
}

async function handler(event, deps) {
  deps = deps || {};
  var env = deps.env || process.env;
  var fetchImpl = deps.fetchImpl || fetch;
  var log = deps.log || function (m) { console.error(m); };
  var timeoutMs = deps.timeoutMs || TIMEOUT_MS;

  if (!event || event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  var data;
  try {
    data = JSON.parse(event.body || "{}");
  } catch (e) {
    return json(200, { ok: true });
  }
  if (!data || typeof data !== "object") return json(200, { ok: true });

  var email = normalizeEmail(data.email);
  if (!email) return json(200, { ok: true });

  var customFields = buildCustomFields(data);
  if (customFields.length === 0) return json(200, { ok: true });

  var apiKey = (env.BEEHIIV_API_KEY || "").trim();
  var pubId = (env.BEEHIIV_PUBLICATION_ID || "").trim() || DEFAULT_PUBLICATION_ID;
  if (!apiKey) {
    log("beehiiv not configured");
    return json(200, { ok: true });
  }

  var headers = {
    Authorization: "Bearer " + apiKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  var base = API_BASE + "/publications/" + encodeURIComponent(pubId) + "/subscriptions";
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, timeoutMs);

  try {
    // 1) Find the existing subscriber. Never create one here.
    var lookup = await fetchImpl(base + "/by_email/" + encodeURIComponent(email), {
      method: "GET",
      headers: headers,
      signal: controller.signal,
    });
    if (lookup.status === 404) return json(200, { ok: true });
    if (!lookup.ok) {
      log("beehiiv lookup failed: status " + lookup.status);
      return json(200, { ok: true });
    }
    var found = await lookup.json().catch(function () { return null; });
    var id = found && found.data && found.data.id;
    if (typeof id !== "string" || !id) return json(200, { ok: true });

    // 2) Update only the whitelisted custom fields of that subscriber.
    var res = await fetchImpl(base + "/" + encodeURIComponent(id), {
      method: "PATCH",
      headers: headers,
      body: JSON.stringify({ custom_fields: customFields }),
      signal: controller.signal,
    });
    if (!res.ok) {
      log("beehiiv update failed: status " + res.status);
      return json(200, { ok: true });
    }
    return json(200, { ok: true });
  } catch (e) {
    log(e && e.name === "AbortError" ? "beehiiv request timed out" : "beehiiv network error");
    return json(200, { ok: true });
  } finally {
    clearTimeout(timer);
  }
}

exports.handler = function (event) {
  return handler(event);
};
// Exported for tests only.
exports._handler = handler;
exports._buildCustomFields = buildCustomFields;
