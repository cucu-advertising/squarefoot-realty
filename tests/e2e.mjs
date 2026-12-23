// End-to-end functional checks against a running server.
// Usage: BASE=http://localhost:3100 node tests/e2e.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import crypto from "node:crypto";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:3100";
const LEADS = process.env.LEADS_FILE ?? "data/leads.jsonl";
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const leadCount = () => (fs.existsSync(LEADS) ? fs.readFileSync(LEADS, "utf8").trim().split("\n").filter(Boolean).length : 0);

const valid = (over = {}) => ({
  kind: "brochure",
  name: "Test Visitor",
  email: "test.visitor@example.com",
  phone: "9876543210",
  project: "the-square",
  propertyType: "under-construction",
  purpose: "investment",
  budget: "4-5cr",
  timeline: "3-months",
  contactVia: "whatsapp",
  consent: true,
  source: "e2e",
  startedAt: Date.now() - 10_000,
  submissionId: crypto.randomUUID(),
  ...over,
});
// The enquiry forms ask the requirement questions first (step 1), then the contact details (step 2).
const REQ_ANSWERS = ["Under construction", "Self-use", "₹4 – 5 Cr", "Within 3 months", "WhatsApp"];
const answerRequirements = async (scope, project) => {
  if (project) await scope.getByRole("radio", { name: project, exact: true }).check();
  for (const a of REQ_ANSWERS) await scope.getByRole("radio", { name: a, exact: true }).check();
  await scope.getByRole("button", { name: /Next: your details/ }).click();
};
const chosenProject = (scope) => scope.locator('input[name="project"]').evaluateAll((els) => els.find((e) => e.checked)?.value ?? "");
const post = (body, headers = {}) =>
  fetch(`${BASE}/api/enquiry`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE, "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers },
    body: JSON.stringify(body),
  });

// ---------- Routes ----------
for (const p of ["/", "/about", "/projects", "/contact", "/brochures", "/privacy", "/sitemap.xml", "/robots.txt",
  "/projects/squarefoot-origin", "/projects/the-square", "/projects/the-urban-ranch", "/projects/trans-elite", "/projects/challa-elite", "/projects/trans-arcade"]) {
  const r = await fetch(BASE + p);
  check(`GET ${p}`, r.status === 200, String(r.status));
}
check("Unknown project 404", (await fetch(`${BASE}/projects/nope`)).status === 404);
{
  const html = await (await fetch(`${BASE}/about`)).text();
  check("About page shows both co-founders", ["Ashok Reddy Alugonda", "Vishwateja Reddy Alugonda", "Novartis and Swiggy", "CBIT, Hyderabad (1985)"].every((t) => html.includes(t)));
  const sq = await (await fetch(`${BASE}/projects/the-square`)).text();
  check("The Square keeps its own promoter line", sq.includes("Promoted with IRA Realty Tech Pvt. Ltd.<") && !sq.includes("Iron Horse"));
  check("About: 'turning lands into landmarks'", html.includes("spent a generation turning lands into landmarks.") && !html.includes("turning land into"));
  const home = await (await fetch(`${BASE}/`)).text();
  check("Home: 'endless possibilities every morning'", home.includes("Open skies, green landscapes and endless possibilities every morning, in every community we build.") && !home.includes("each new morning"));
  const contact = await (await fetch(`${BASE}/contact`)).text();
  check("Contact: 'Corporate office' with its map pinned on the office", contact.includes("Corporate office") && contact.includes("q=17.2142192%2C78.5461665") && contact.includes("destination=17.2142192%2C78.5461665"));
  check("Contact: no sharer's start point from the office link", !contact.includes("17.5312855") && !contact.includes("maps/dir/17."));
}

// ---------- SEO: client's meta titles, descriptions and keywords; Search Console; Google Tag Manager ----------
{
  const SEO = [
  ["/", "Best Luxury Villa Projects in Hyderabad | Squarefoot Realty", "Explore the Best Luxury Villa Projects in Hyderabad with Squarefoot Realty. Discover thoughtfully planned homes and premium residential communities.", "villa projects in hyderabad, villas in hyderabad, luxury villas in hyderabad, residential apartments, apartments in hyderabad, luxury homes in hyderabad, villa homes"],
  ["/about", "Villa Projects | Trusted Real Estate Developers in Hyderabad - About Us", "Discover Villa Projects by trusted Real Estate Developers in Hyderabad. Learn about Squarefoot Realty's experience in creating quality residential spaces.", "real estate developers in hyderabad, residential projects in hyderabad, residential villas, villa ventures in hyderabad, luxury homes in hyderabad"],
  ["/projects", "Premium Villas | Residential Projects in Hyderabad | Squarefoot Realty", "Explore Premium Villas and Residential Projects in Hyderabad by Squarefoot Realty. Discover thoughtfully planned homes in promising locations.", "residential projects in hyderabad, villa projects in hyderabad, upcoming villa projects in hyderabad, luxury villa projects, apartments in hyderabad, villa communities in hyderabad"],
  ["/projects/squarefoot-origin", "Signature Villas in Manneguda, Hyderabad | Squarefoot Origin", "Discover Signature Villas in Manneguda, Hyderabad at Squarefoot Origin. Explore thoughtfully designed villa homes in a well-planned community.", "manneguda villas, villa projects in hyderabad, residential villas, villa homes, luxury homes in hyderabad, villa house"],
  ["/projects/the-urban-ranch", "Luxury Villas in Hyderabad | Ultra-Luxury Residences - Urban Ranch", "Explore Luxury Villas in Hyderabad at Urban Ranch. Discover Ultra-Luxury Residences designed for spacious, comfortable and elevated living.", "luxury villas in hyderabad, villa projects in hyderabad, villa communities in hyderabad, residential villas, luxury villa projects, villa homes"],
  ["/projects/the-square", "The Square | Premium Villa Projects in Hyderabad", "Discover The Square, featuring Premium Villa Projects in Hyderabad. Explore thoughtfully planned villa homes and an exceptional residential lifestyle.", "premium villa projects in hyderabad, luxury villa projects in hyderabad, villas in hyderabad, duplex villas in hyderabad, villa homes, residential villas"],
  ["/projects/challa-elite", "Elite villa projects in Hyderabad | Signature villa projects - Challa Elite", "Explore Elite villa projects in Hyderabad with Challa Elite. Discover Signature villa projects designed for comfortable and premium residential living.", "luxury villas in hyderabad, villa projects in hyderabad, residential villas, luxury homes in hyderabad, villa house, villa ventures in hyderabad"],
  ["/projects/trans-elite", "Residential Projects in Adibatla, Hyderabad | Gated Community Villas - Trans Elite", "Discover Residential Projects in Adibatla, Hyderabad at Trans Elite. Explore Gated Community Villas with thoughtfully planned residential spaces.", "villas in adibatla, villas in adibatla hyderabad, residential projects in hyderabad, villa projects in adibatla hyderabad, residential villas, rera approved projects"],
  ["/projects/trans-arcade", "Spacious villas in Adibatla Hyderabad | Modern villa homes - Trans Arcade", "Explore Spacious villas in Adibatla Hyderabad at Trans Arcade. Discover Modern villa homes designed for comfortable and contemporary living.", "commercial properties in adibatla, commercial spaces in hyderabad, properties in adibatla, real estate in adibatla, commercial projects in hyderabad"],
  ["/contact", "Hyderabad Real Estate | Premium duplex villas in Hyderabad - Contact", "Connect with Squarefoot Realty for Hyderabad Real Estate enquiries. Explore Premium duplex villas in Hyderabad and find your ideal residential property.", "squarefoot realty contact, real estate in hyderabad, villas in hyderabad, residential apartments, luxury villa projects, property developers in hyderabad"]
  ];
  const decode = (t) => t.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const metaContent = (html, name) => [...html.matchAll(new RegExp(`<meta name="${name}" content="([^"]*)"`, "g"))].map((m) => decode(m[1]));
  for (const [p, title, description, keywords] of SEO) {
    const html = await (await fetch(BASE + p)).text();
    const t = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "");
    const d = metaContent(html, "description")[0] ?? "";
    const k = metaContent(html, "keywords")[0] ?? "";
    check(`SEO ${p}: title, description and keywords as supplied`, t === title && d === description && k === keywords, JSON.stringify({ t, d, k }));
  }
  for (const p of ["/", "/about", "/projects", "/contact", "/brochures", "/privacy", "/projects/the-square", "/projects/trans-arcade"]) {
    const html = await (await fetch(BASE + p)).text();
    const head = html.slice(0, html.indexOf("</head>"));
    const ver = metaContent(head, "google-site-verification");
    check(`${p}: Search Console tag in <head>`, ver.length === 2 && ver.includes("a_Vlx3ufbx8YTbU3SW-2teDdcvR3ib7QYrN2oyOUFiY") && ver.includes("a_VIx3ufbx8YTbU3SW-2teDdcvR3ib7QYrN2oyOUFiY"), ver.join(" | "));
    check(`${p}: Google Tag Manager in <head>`, head.includes('src="https://www.googletagmanager.com/gtm.js?id=GTM-MLXPD7RV"') && head.includes("window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());") && html.split('<script async="" src="https://www.googletagmanager.com/gtm.js?id=GTM-MLXPD7RV">').length === 2);
  }
  const arcade = await (await fetch(`${BASE}/projects/trans-arcade`)).text();
  check("Trans Arcade page: name, commercial, Adibatla, 60,000 sft, OC, its photo", ["Trans Arcade", "Commercial", "Adibatla · ORR Exit-12", "60,000", "Occupancy certificate received", "/images/trans-arcade/exterior.jpg"].every((x) => arcade.includes(x)));
  check("Trans Arcade page: 'Enquire now' opens the form with Commercial chosen", arcade.includes('href="/contact?project=commercial"'));
  check("Trans Arcade page: map on its own site pin", arcade.includes("17.234653"));
  const home = await (await fetch(`${BASE}/`)).text();
  check("Menu and footer link Trans Arcade to /projects/trans-arcade, nothing to /projects#delivered", home.includes('href="/projects/trans-arcade"') && !home.includes('href="/projects#delivered"'));
  const map = await (await fetch(`${BASE}/sitemap.xml`)).text();
  check("Sitemap is the client's file, byte for byte, listing /projects/trans-arcade/", map === fs.readFileSync("public/sitemap.xml", "utf8") && map.includes("<loc>https://sftrealty.in/projects/trans-arcade/</loc>") && map.split("<loc>").length === 13);
  // Canonical URLs: the sheet's addresses, each ending in "/" like the sitemap; one per page, in <head>.
  const CANONICAL = Object.fromEntries(["/", "/about", "/projects", "/contact", "/brochures", "/privacy",
    "/projects/squarefoot-origin", "/projects/the-urban-ranch", "/projects/the-square", "/projects/challa-elite",
    "/projects/trans-elite", "/projects/trans-arcade"].map((p) => [p, p === "/" ? "/" : `${p}/`]));
  for (const [p, want] of Object.entries(CANONICAL)) {
    const html = await (await fetch(BASE + p)).text();
    const all = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
    const head = html.slice(0, html.indexOf("</head>"));
    const got = (all[0] ?? "").replace(/^https?:\/\/[^/]+/, "");
    check(`${p}: canonical is exactly ${want}`, all.length === 1 && head.includes('rel="canonical"') && got === want, all.join(" | "));
  }
  const robots = await (await fetch(`${BASE}/robots.txt`)).text();
  check("robots.txt: the sheet's rules, Sitemap line naming sitemap.xml", /^User-Agent: \*\nDisallow: \nDisallow: \/cgi-bin\/\n\nSitemap: https?:\/\/[^/\s]+\/sitemap\.xml\n?$/.test(robots), JSON.stringify(robots));
}

// ---------- Brochure files are not public ----------
for (const p of ["/the-square.pdf", "/brochures/the-square.pdf", "/private/brochures/the-square.pdf", "/private/brochures/the-urban-ranch.pdf", "/api/brochure/the-square", "/api/brochure/squarefoot-origin"]) {
  const r = await fetch(BASE + p, { redirect: "manual", headers: { accept: "application/json" } });
  check(`No public access ${p}`, r.status === 403 || r.status === 404, String(r.status));
}
{
  const r = await fetch(`${BASE}/api/brochure/the-square`, { redirect: "manual", headers: { accept: "text/html" } });
  check("Ungated browser hit redirects to the brochure form", r.status === 303 && r.headers.get("location")?.includes("/brochures?project=the-square"), `${r.status} ${r.headers.get("location")}`);
  const html = await (await fetch(`${BASE}/brochures`)).text();
  check("Brochure page names all three brochures", ["The Square brochure", "The Urban Ranch brochure", "Squarefoot Origin brochure"].every((t) => html.includes(t)));
  check("Brochure page has no link to a PDF or download URL", !/\/api\/brochure\/|token=|private\/brochures|sft-brochures|href="[^"]*\.pdf/i.test(html));
  for (const slug of ["trans-elite", "challa-elite"]) {
    const x = await fetch(`${BASE}/api/brochure/${slug}`, { redirect: "manual", headers: { accept: "application/json" } });
    check(`No brochure offered for ${slug}`, x.status === 404, String(x.status));
  }
}

// ---------- Validation & spam ----------
{
  const r = await post(valid({ name: "", email: "bad", phone: "123", consent: false }));
  const j = await r.json();
  check("Server rejects invalid fields (422)", r.status === 422 && j.fields?.name && j.fields?.email && j.fields?.phone && j.fields?.consent, JSON.stringify(j.fields));
}
{
  const r = await post(valid({ propertyType: undefined, purpose: "", budget: "10cr", timeline: "someday", contactVia: "fax" }));
  const j = await r.json();
  check("Server rejects missing or unknown requirement answers (422)", r.status === 422 && ["propertyType", "purpose", "budget", "timeline", "contactVia"].every((k) => j.fields?.[k]), JSON.stringify(j.fields));
}
check("Honeypot rejected", (await post(valid({ company: "spam inc" }))).status === 400);
check("Too-fast submission rejected", (await post(valid({ startedAt: Date.now() }))).status === 400);
check("Cross-origin POST rejected", (await post(valid(), { origin: "https://evil.example" })).status === 403);
check("Unknown project rejected", (await post(valid({ project: "made-up" }))).status === 422);
{
  const r = await post(valid({ project: "layouts-plots" }));
  const j = await r.json();
  check("Brochure request without a brochure chosen → field error", r.status === 422 && Boolean(j.fields?.brochures), `${r.status} ${JSON.stringify(j.fields)}`);
  const r2 = await post(valid({ brochures: ["trans-elite"], project: "trans-elite" }));
  check("Brochure that is not offered → rejected", r2.status === 422 || r2.status === 404, String(r2.status));
}

// ---------- Successful gated flow ----------
const before = leadCount();
const sub = valid();
const r1 = await post(sub);
const j1 = await r1.json();
check("Valid brochure enquiry accepted", r1.status === 200 && j1.ok && j1.downloadUrl?.startsWith("/api/brochure/the-square?token="), JSON.stringify(j1).slice(0, 120));
const cookie = r1.headers.get("set-cookie")?.split(";")[0];
check("Access cookie issued (httpOnly)", Boolean(cookie) && /HttpOnly/i.test(r1.headers.get("set-cookie") ?? ""));
check("Lead recorded once", leadCount() === before + 1, `${before} → ${leadCount()}`);
{
  const lead = JSON.parse(fs.readFileSync(LEADS, "utf8").trim().split("\n").pop());
  const fields = ["name", "email", "phone", "project", "source", "timestamp", "consent", "consentText", "consentAt", "kind"];
  check("Lead has name/email/phone/project/source/timestamp/consent", fields.every((f) => lead[f] !== undefined) && lead.phone === "+919876543210", fields.filter((f) => lead[f] === undefined).join(","));
  check("Lead keeps the requirement answers", lead.propertyType === "under-construction" && lead.purpose === "investment" && lead.budget === "4-5cr" && lead.timeline === "3-months" && lead.contactVia === "whatsapp", JSON.stringify(lead).slice(0, 200));
}
{
  const dup = await post(sub);
  const jd = await dup.json();
  check("Duplicate submission is idempotent", jd.id === j1.id && leadCount() === before + 1);
}
{
  const r = await fetch(BASE + j1.downloadUrl);
  const buf = Buffer.from(await r.arrayBuffer());
  const expected = fs.readFileSync("private/brochures/the-square.pdf");
  check("Token downloads the correct PDF", r.status === 200 && r.headers.get("content-type") === "application/pdf" && sha(buf) === sha(expected), `${r.status} ${buf.length}B`);
  check("Download is an attachment, not cached publicly", /attachment/.test(r.headers.get("content-disposition") ?? "") && /no-store/.test(r.headers.get("cache-control") ?? ""));
}
{
  const token = new URL(BASE + j1.downloadUrl).searchParams.get("token");
  const r = await fetch(`${BASE}/api/brochure/squarefoot-origin?token=${encodeURIComponent(token)}`, { headers: { accept: "application/json" } });
  check("Token for one project cannot unlock another", r.status === 403, String(r.status));
  const tampered = token.slice(0, -3) + (token.endsWith("AAA") ? "BBB" : "AAA");
  const r2 = await fetch(`${BASE}/api/brochure/the-square?token=${encodeURIComponent(tampered)}`, { headers: { accept: "application/json" } });
  check("Tampered token rejected", r2.status === 403, String(r2.status));
}
{
  const s = await (await fetch(`${BASE}/api/brochure-status?project=the-square`, { headers: { cookie } })).json();
  check("Session cookie marks brochure unlocked", s.unlocked === true);
  const r = await fetch(`${BASE}/api/brochure/the-square`, { headers: { cookie, accept: "application/json" } });
  check("Session cookie re-download works without re-entering details", r.status === 200);
  const r2 = await fetch(`${BASE}/api/brochure/the-urban-ranch`, { headers: { cookie, accept: "application/json" } });
  check("Session cookie does not unlock other projects", r2.status === 403);
}
{
  // Two brochures in one request: one link each, each the right file, with a clear file name.
  const r = await post(valid({ project: "", brochures: ["the-urban-ranch", "squarefoot-origin"] }));
  const j = await r.json();
  check("Two brochures in one request → two links", r.status === 200 && j.downloads?.length === 2 && j.downloads[0].slug === "the-urban-ranch" && j.downloads[1].slug === "squarefoot-origin", JSON.stringify(j).slice(0, 160));
  const names = { "the-urban-ranch": "The-Urban-Ranch-Brochure-Squarefoot-Realty.pdf", "squarefoot-origin": "Squarefoot-Origin-Brochure-Squarefoot-Realty.pdf" };
  for (const d of j.downloads ?? []) {
    const res = await fetch(BASE + d.url);
    const buf = Buffer.from(await res.arrayBuffer());
    check(`Correct brochure for ${d.slug}`, sha(buf) === sha(fs.readFileSync(`private/brochures/${d.slug}.pdf`)) && (res.headers.get("content-disposition") ?? "").includes(names[d.slug]), `${buf.length}B ${res.headers.get("content-disposition")}`);
  }
  const lead = JSON.parse(fs.readFileSync(LEADS, "utf8").trim().split("\n").pop());
  check("Lead records which brochures were asked for", JSON.stringify(lead.brochures) === JSON.stringify(["the-urban-ranch", "squarefoot-origin"]) && lead.project === "the-urban-ranch");
  const c2 = r.headers.get("set-cookie")?.split(";")[0];
  const both = await Promise.all(["the-urban-ranch", "squarefoot-origin", "the-square"].map((s) => fetch(`${BASE}/api/brochure/${s}`, { headers: { cookie: c2, accept: "application/json" } }).then((x) => x.status)));
  check("Cookie unlocks exactly the brochures asked for", both.join() === "200,200,403", both.join());
}
{
  const r = await post(valid({ kind: "contact", project: "squarefoot-origin", message: "Site visit please" }));
  const j = await r.json();
  check("Contact enquiry accepted (no download link)", r.status === 200 && j.ok && !j.downloadUrl);
}

// ---------- Browser flows ----------
const browser = await chromium.launch();
const consoleErrors = [];
// The enquiry pop-up has its own checks below; in every other browser test it counts as already closed.
const popupContext = browser.newContext.bind(browser);
browser.newContext = async (opts) => {
  const ctx = await popupContext(opts);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("sf-enquiry-popup", JSON.stringify({ closed: Date.now() }));
    } catch {}
  });
  return ctx;
};
// Wait for the first-visit preloader and the hero entrance to finish.
const ready = async (page) => {
  await page.waitForFunction(() => window.__sfReady === true, null, { timeout: 15000 });
  await sleep(1800);
};
const toY = (page, y) => page.evaluate((y) => (window.__lenis ? window.__lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y)), y);

// Brochure page: choose, send details, then (and only then) download
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  await page.goto(`${BASE}/brochures?project=the-square`, { waitUntil: "networkidle" });
  await ready(page);
  const box = (name) => page.getByRole("checkbox", { name: new RegExp(name) });
  check("Brochure form ticks the project you came from", (await box("The Square brochure").isChecked()) && !(await box("The Urban Ranch brochure").isChecked()) && !(await box("Squarefoot Origin brochure").isChecked()));
  check("Brochure choices show pages and size", /PDF · 27 pages · \d+ MB/.test(await page.locator(".bro-opt").first().innerText()));
  check("No download links before the form is sent", (await page.locator('a[href*="/api/brochure/"], a[href*=".pdf"], a[download]').count()) === 0);
  check("Brochure form starts with the questions (step 1 of 2), details come after", (await page.locator('form[data-step="1"]').count()) === 1 && (await page.getByLabel(/Full name/).count()) === 0 && (await page.getByRole("radio", { name: "Above ₹5 Cr", exact: true }).count()) === 1);
  await page.getByRole("button", { name: /Next: your details/ }).click();
  check("Next with nothing answered: each question asks for a choice, still on step 1", (await page.getByText("Please choose one.").count()) === 5 && (await page.locator('form[data-step="1"]').count()) === 1);
  await box("The Square brochure").uncheck();
  await answerRequirements(page);
  check("Next with no brochure ticked shows an error, no download", (await page.getByText("Please choose at least one brochure.").count()) === 1 && (await page.locator('form[data-step="1"]').count()) === 1 && (await page.locator("a[download]").count()) === 0);
  await box("The Square brochure").check();
  await box("The Urban Ranch brochure").check();
  await page.getByRole("button", { name: /Next: your details/ }).click();
  check("With every question answered, Next moves to the details (step 2 of 2)", (await page.locator('form[data-step="2"]').count()) === 1 && (await page.getByText("Step 2 of 2").count()) === 1);
  await page.getByRole("button", { name: /Back/ }).click();
  check("Back returns to the questions with the answers kept", (await page.getByRole("radio", { name: "₹4 – 5 Cr", exact: true }).isChecked()) && (await box("The Urban Ranch brochure").isChecked()));
  await page.getByRole("button", { name: /Next: your details/ }).click();
  await page.getByLabel(/Full name/).fill("Brochure Tester");
  await page.getByLabel(/Mobile number/).fill("9876501234");
  await page.getByLabel(/^Email/).fill("brochure.tester@example.com");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await sleep(2600);
  check("Button says brochures when two are ticked", (await page.getByRole("button", { name: /Get the brochures/ }).count()) === 1);
  const leadsBefore = leadCount();
  await page.getByRole("button", { name: /Get the brochures/ }).click();
  await page.getByRole("heading", { name: "Your brochures are ready." }).waitFor({ timeout: 10000 });
  const links = page.locator(".bro-dl a");
  check("After sending: one named download per chosen brochure", (await links.count()) === 2 && (await links.nth(0).innerText()).includes("The Square brochure") && (await links.nth(1).innerText()).includes("The Urban Ranch brochure"));
  {
    const lead = JSON.parse(fs.readFileSync(LEADS, "utf8").trim().split("\n").pop());
    check("Brochure enquiry recorded as a lead, with the answers", leadCount() === leadsBefore + 1 && lead.propertyType === "under-construction" && lead.purpose === "self-use" && lead.budget === "4-5cr" && lead.timeline === "3-months" && lead.contactVia === "whatsapp", JSON.stringify(lead).slice(0, 220));
  }
  const [dl] = await Promise.all([page.waitForEvent("download"), links.nth(1).click()]);
  const saved = await dl.path();
  check("Download saves the right brochure under its clear name", dl.suggestedFilename() === "The-Urban-Ranch-Brochure-Squarefoot-Realty.pdf" && sha(fs.readFileSync(saved)) === sha(fs.readFileSync("private/brochures/the-urban-ranch.pdf")), dl.suggestedFilename());
  await page.getByRole("button", { name: "Get another brochure" }).click();
  check("'Get another brochure' starts from the choices with the answers kept", (await page.locator('form[data-step="1"]').count()) === 1 && (await page.getByRole("radio", { name: "Within 3 months", exact: true }).isChecked()));
  await page.getByRole("button", { name: /Next: your details/ }).click();
  check("'Get another brochure' keeps the details filled in", (await page.getByLabel(/Full name/).inputValue()) === "Brochure Tester");
  // Phone layout: no sideways scroll on the brochure page.
  await page.setViewportSize({ width: 375, height: 760 });
  await sleep(400);
  check("Brochure page fits a phone screen", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await ctx.close();
}

// Enquiry pop-up on opening the site, floating WhatsApp / call buttons, footer credit
for (const [tag, opts] of [["desktop", { viewport: { width: 1440, height: 900 } }], ["phone", { ...devices["iPhone 13"] }]]) {
  const ctx = await popupContext({ ...opts, extraHTTPHeaders: { "x-forwarded-for": `10.7.7.${tag === "phone" ? 2 : 1}` } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(`${tag} pop-up: ${e.message}`));
  const dialog = page.getByRole("dialog", { name: /Let's find your new home/ });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__sfReady === true, null, { timeout: 15000 });
  check(`[${tag}] Pop-up waits until the page has come in`, (await dialog.count()) === 0);
  await dialog.waitFor({ timeout: 6000 }).catch(() => {});
  check(`[${tag}] Enquiry pop-up opens shortly after the site opens`, await dialog.isVisible());
  check(`[${tag}] Pop-up holds the enquiry form and a × button`, (await dialog.getByRole("radio", { name: "The Square", exact: true }).count()) === 1 && (await dialog.getByRole("radio", { name: "Just exploring", exact: true }).count()) === 1 && (await dialog.getByRole("button", { name: "Close" }).isVisible()));
  check(`[${tag}] Page behind the pop-up does not scroll`, await page.evaluate(() => document.documentElement.style.overflow === "hidden"));
  // Measure once the slide-in has finished.
  await page.waitForFunction(() => document.querySelector(".epop__card")?.getAnimations().every((an) => an.playState !== "running"), null, { timeout: 3000 }).catch(() => {});
  const card = await page.locator(".epop__card").boundingBox();
  const vp = page.viewportSize();
  check(`[${tag}] Pop-up fits the screen`, card.x >= 0 && card.x + card.width <= vp.width + 0.5 && card.y >= -0.5 && card.y + card.height <= vp.height + 0.5, JSON.stringify(card));
  const wa = page.locator(".fab__btn--wa");
  const call = page.locator(".fab__btn--call");
  check(`[${tag}] Floating WhatsApp and call buttons use the company number`, (await wa.getAttribute("href")).startsWith("https://wa.me/918978889519?text=") && (await call.getAttribute("href")) === "tel:+918978889519" && (await wa.getAttribute("target")) === "_blank");
  await dialog.getByRole("button", { name: "Close" }).click();
  await sleep(600);
  check(`[${tag}] × closes the pop-up and the page scrolls again`, (await dialog.count()) === 0 && (await page.evaluate(() => document.documentElement.style.overflow === "")));
  const wb = await wa.boundingBox();
  const cb = await call.boundingBox();
  check(`[${tag}] Buttons float at the bottom right`, cb.x + cb.width <= vp.width - 12 && cb.x > vp.width - 90 && cb.y + cb.height <= vp.height - 12 && cb.y + cb.height > vp.height - 40 && wb.y + wb.height <= cb.y, JSON.stringify({ wb, cb }));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__sfReady === true, null, { timeout: 15000 });
  await sleep(4500);
  check(`[${tag}] Once closed, the pop-up does not keep coming back`, (await dialog.count()) === 0);
  await page.evaluate(() => (window.__lenis ? window.__lenis.scrollTo(document.documentElement.scrollHeight, { immediate: true, force: true }) : window.scrollTo(0, document.documentElement.scrollHeight)));
  await sleep(900);
  check(`[${tag}] Footer credit: Designed and developed by Cucu Advertising`, await page.locator("footer").getByText("Designed and developed by Cucu Advertising", { exact: true }).isVisible());
  const totop = await page.locator(".footer__totop").boundingBox();
  const fab = await page.locator(".fab").boundingBox();
  const hit = !(totop.x + totop.width <= fab.x || fab.x + fab.width <= totop.x || totop.y + totop.height <= fab.y || fab.y + fab.height <= totop.y);
  check(`[${tag}] Floating buttons leave 'Back to top' uncovered`, !hit, JSON.stringify({ totop, fab }));
  await ctx.close();
}
{
  const ctx = await popupContext({ viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { "x-forwarded-for": "10.7.7.3" } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(`pop-up: ${e.message}`));
  const dialog = page.getByRole("dialog");
  await page.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__sfReady === true, null, { timeout: 15000 });
  await sleep(4000);
  check("No pop-up on the contact page (it already is the form)", (await dialog.count()) === 0);
  await page.goto(`${BASE}/projects/the-urban-ranch`, { waitUntil: "networkidle" });
  await dialog.waitFor({ timeout: 8000 });
  check("On a project page the pop-up starts with that project chosen", (await chosenProject(dialog)) === "the-urban-ranch");
  await page.evaluate(() => localStorage.removeItem("sf-enquiry-popup"));
  await page.goto(`${BASE}/projects/trans-arcade`, { waitUntil: "networkidle" });
  await dialog.waitFor({ timeout: 8000 });
  check("On Trans Arcade the pop-up starts with Commercial chosen", (await chosenProject(dialog)) === "commercial" && (await dialog.getByRole("radio", { name: "Commercial", exact: true }).isChecked()));
  await page.goto(`${BASE}/projects/the-urban-ranch`, { waitUntil: "networkidle" });
  await dialog.waitFor({ timeout: 8000 });
  check("WhatsApp message names the project", decodeURIComponent((await page.locator(".fab__btn--wa").getAttribute("href")).split("text=")[1]).includes("The Urban Ranch"));
  for (let i = 0; i < 16; i++) await page.keyboard.press("Tab");
  check("Tab keeps focus inside the pop-up", await page.evaluate(() => Boolean(document.activeElement?.closest(".epop__card"))));
  await page.keyboard.press("Escape");
  await sleep(600);
  check("Esc closes the pop-up", (await dialog.count()) === 0);
  // A failed send shows the error, never a thank-you; a real send is saved as a lead.
  await page.evaluate(() => localStorage.removeItem("sf-enquiry-popup"));
  await page.route("**/api/enquiry", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Something went wrong. Please try again or call us directly." }) }));
  await page.goto(`${BASE}/about`, { waitUntil: "networkidle" });
  await dialog.waitFor({ timeout: 8000 });
  await answerRequirements(dialog, "The Square");
  await dialog.getByLabel(/Full name/).fill("Popup Tester");
  await dialog.getByLabel(/Mobile number/).fill("9876507777");
  await dialog.getByLabel(/^Email/).fill("popup.tester@example.com");
  await dialog.getByRole("checkbox", { name: /I agree/ }).check();
  await sleep(2600);
  await dialog.getByRole("button", { name: /Send enquiry/ }).click();
  await sleep(1200);
  check("If sending fails, the pop-up shows the error and no thank-you", (await dialog.getByText("Thank you.").count()) === 0 && (await dialog.getByText(/Something went wrong/).count()) === 1);
  await page.unroute("**/api/enquiry");
  const before = leadCount();
  await dialog.getByRole("button", { name: /Send enquiry/ }).click();
  await dialog.getByRole("heading", { name: "Thank you." }).waitFor({ timeout: 10000 });
  const lead = JSON.parse(fs.readFileSync(LEADS, "utf8").trim().split("\n").pop());
  check("Pop-up enquiry is saved as a lead", leadCount() === before + 1 && lead.source === "popup" && lead.project === "the-square" && lead.name === "Popup Tester" && lead.contactVia === "whatsapp", JSON.stringify(lead).slice(0, 160));
  await dialog.getByRole("button", { name: /Continue to the website/ }).click();
  await sleep(600);
  check("Continue closes the thank-you", (await dialog.count()) === 0);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__sfReady === true, null, { timeout: 15000 });
  await sleep(4500);
  check("After sending an enquiry the pop-up is not shown again", (await dialog.count()) === 0);
  await ctx.close();
}

// Desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => (window.__sfNoAutoplay = true)); // autoplay has its own test below
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  await page.goto(`${BASE}/projects/the-square`, { waitUntil: "networkidle" });
  await ready(page);
  const heroBro = page.locator(".hero").getByRole("link", { name: /Download brochure/ });
  check("Hero 'Download brochure' leads to the brochure form for this project", (await heroBro.getAttribute("href")) === "/brochures?project=the-square", String(await heroBro.getAttribute("href")));
  check("Project page has no direct brochure file link", (await page.locator('a[href*=".pdf"], a[href*="/api/brochure/"]').count()) === 0);
  const heroEnquire = page.locator(".hero").getByRole("link", { name: /Enquire now/ });
  check("Hero 'Enquire now' leads to the contact page for this project", (await heroEnquire.getAttribute("href")) === "/contact?project=the-square", String(await heroEnquire.getAttribute("href")));
  check("No 'next project' section at the end of a project", (await page.locator(".nextp").count()) === 0);
  const dir = await page.locator(".map__actions").getByRole("link", { name: "Get directions" }).getAttribute("href");
  check("Project map offers directions to the exact site", dir === "https://www.google.com/maps/dir/?api=1&destination=17.214721%2C78.548666", String(dir));
  check("Project map opens the site's own Google Maps pin", (await page.locator(".map__actions").getByRole("link", { name: "Open in Google Maps" }).getAttribute("href")) === "https://maps.app.goo.gl/RpviW3FwaGpFM2vx7");
  await heroEnquire.click();
  await page.waitForURL("**/contact?project=the-square");
  await sleep(1200);
  check("Contact page arrives with the project selected", (await chosenProject(page.locator("main"))) === "the-square");
  check("Contact page has no hero banner", (await page.locator("[data-hero]").count()) === 0);
  await answerRequirements(page.locator("main"));
  await page.locator("main").getByRole("button", { name: /Send enquiry/ }).click();
  check("Client-side validation shows errors", (await page.locator(".field__error").count()) >= 3);
  await page.goto(`${BASE}/projects/the-square`, { waitUntil: "networkidle" });
  await ready(page);

  // Floor plan tabs + lightbox
  await page.getByRole("tab", { name: /Type 2/ }).click();
  check("Floor-plan tab switches", (await page.locator("#plan-panel img").getAttribute("alt"))?.includes("Type 2 West facing"));
  check("The Square hero is the street view", (await page.locator(".hero img").first().getAttribute("src"))?.includes("Square.jpeg"));
  check("The Square shows 6 months to handover", (await page.locator(".hero").textContent())?.includes("6 months to handover"));
  check("Club The Square uses the new clubhouse image", (await page.locator(".gallery img, .exp__layer img").evaluateAll((els) => els.some((e) => (e.getAttribute("src") ?? "").includes("club-the-square")))) === true);
  check("Floor plans need no 'tap to expand' line", (await page.getByText(/Tap a plan to expand/).count()) === 0);
  await page.locator("#plan-panel .plans__img").click();
  const lb = page.getByRole("dialog", { name: "Floor plan viewer" });
  await lb.waitFor();
  await lb.getByRole("button", { name: "Zoom in" }).click();
  check("Plan viewer zoom toggles", (await lb.getByRole("button", { name: "Zoom out" }).count()) === 1);
  await page.keyboard.press("Escape");
  check("Plan viewer closes on Escape", (await page.getByRole("dialog", { name: "Floor plan viewer" }).count()) === 0);

  // Gallery lightbox w/ arrows
  await page.locator(".focus__open").first().click();
  const gl = page.getByRole("dialog", { name: "Gallery" });
  await gl.waitFor();
  const c1 = await gl.locator(".lightbox__counter").innerText();
  await page.keyboard.press("ArrowRight");
  const c2 = await gl.locator(".lightbox__counter").innerText();
  check("Gallery lightbox navigates", c1 !== c2, `${c1} → ${c2}`);
  await page.keyboard.press("Escape");

  // Map click-to-load
  check("Map shows directly (no Load map button)", (await page.locator(".map iframe").count()) === 1 && (await page.getByRole("button", { name: "Load map" }).count()) === 0);

  // Pinned exploration on a project page: the rail jumps to a view
  await page.locator(".explore").scrollIntoViewIfNeeded();
  await sleep(800);
  await page.locator(".exp__rail button").nth(2).click();
  await sleep(2600);
  check("Exploration rail scrolls to the chosen view", (await page.locator(".exp__title").innerText()).trim() === "East facing villa", await page.locator(".exp__title").innerText());

  // Desktop nav + dropdown + active state + back/forward
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Show projects" }).click();
  await page.locator("#nav-projects").getByRole("link", { name: /Challa Elite/ }).click();
  await page.waitForURL("**/projects/challa-elite");
  check("Nav dropdown navigates to project", page.url().endsWith("/projects/challa-elite"));
  await sleep(600);
  check("Projects dropdown closes after choosing a project", (await page.locator("#nav-projects").evaluate((el) => getComputedStyle(el).visibility)) === "hidden");
  check("Feature cards use the logo yellow, not black", (await page.locator(".fcard").first().evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgb(254, 204, 0)");
  check("Active nav indicator", (await page.locator(".nav a[aria-current='page']").first().innerText()).toUpperCase().includes("PROJECTS"));
  await page.goBack();
  await page.waitForURL(BASE + "/");
  await page.goForward();
  await page.waitForURL("**/challa-elite");
  check("Browser back/forward works", page.url().endsWith("/challa-elite"));

  // Projects page: same layout as home (hero → projects row → delivered reel → closing)
  await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
  await ready(page);
  const active = (await page.locator(".prail__card h3").allTextContents()).map((t) => t.trim());
  const delivered = (await page.locator(".reel__info h3").allTextContents()).map((t) => t.trim());
  check("Projects page lists the 3 current projects in one row", active.join("|") === "Squarefoot Origin|The Urban Ranch|The Square", active.join(", "));
  check("Projects page lists the 4 delivered projects as text cards", ["Trans Elite", "Challa Elite", "Trans Arcade", "Lokeshwari Residency"].every((n) => delivered.includes(n)) && (await page.locator(".reel__card img").count()) === 0, delivered.join(", "));
  check("Projects page: Origin card uses a supplied render", (await page.locator(".prail__card", { hasText: "Squarefoot Origin" }).locator("img").getAttribute("src"))?.includes("squarefoot-origin"));
  check("Projects page ends with an Enquire now closing", (await page.locator(".closing").getByRole("link", { name: /Enquire now/ }).count()) === 1);
  {
    const top = await page.evaluate(() => document.querySelector(".prail").getBoundingClientRect().top + window.scrollY);
    await toY(page, top + 2);
    await sleep(1500);
    const btn = page.locator(".prail__card .pill--light").first();
    const before = await btn.evaluate((el) => getComputedStyle(el).backgroundColor);
    await btn.hover();
    await sleep(600);
    const after = await btn.evaluate((el) => getComputedStyle(el).backgroundColor);
    check("Light buttons turn black on hover", after === "rgb(26, 26, 24)" && before !== after, `${before} → ${after}`);
    await page.mouse.move(5, 5);
    await page.locator(".prail__card").first().locator(".rail-pager button").nth(2).click();
    await sleep(2600);
    const third = await page.locator(".prail__card").nth(2).boundingBox();
    {
    const tag = await page.locator(".prail__card").first().locator(".prail__top").boundingBox();
    const label = await page.locator(".prail__card").first().locator(".prail__body").boundingBox();
    check("Project card status tag sits clear of the text", Boolean(tag && label) && tag.y + tag.height <= label.y, `${tag?.y}+${tag?.height} vs ${label?.y}`);
  }
  check("Card numbers 01 / 02 / 03 bring that project into view", Boolean(third) && third.x >= 0 && third.x + third.width <= 1442, `${third?.x} + ${third?.width}`);
  }

  // The Urban Ranch: renders, plans and RERA from the supplied material
  await page.goto(`${BASE}/projects/the-urban-ranch`, { waitUntil: "networkidle" });
  await ready(page);
  check("Urban Ranch hero uses a supplied render", (await page.locator(".hero img").first().getAttribute("src"))?.includes("the-urban-ranch"));
  check("Urban Ranch shows master plan and three villa types", (await page.locator(".plans__tabs [role='tab']").count()) === 4);
  check("Urban Ranch shows its TG RERA number", (await page.locator(".meta-line").innerText()).includes("TG RERA No. P02400009631"));
  check("Urban Ranch: promoted with IRA Realty Tech Pvt. Ltd. & Iron Horse LLP", (await page.locator(".meta-line").innerText()).includes("Promoted with IRA Realty Tech Pvt. Ltd. & Iron Horse LLP"));
  check("Urban Ranch is ongoing (Enquire now, not Register interest)", (await page.locator(".hero").textContent())?.includes("Ongoing") && (await page.getByText("Register interest").count()) === 0);

  // Squarefoot Origin: supplied renders and plans are wired in, and every image on the page serves
  await page.goto(`${BASE}/projects/squarefoot-origin`, { waitUntil: "networkidle" });
  await ready(page);
  check("Origin hero uses a supplied render", (await page.locator(".hero img").first().getAttribute("src"))?.includes("squarefoot-origin"));
  const planTabs = (await page.locator(".plans__tabs [role='tab']").allTextContents()).map((t) => t.trim());
  check("Origin plans match the other projects: master plan, Type 1 East, Type 2 West", planTabs.join("|") === "Master plan|Type 1 · East facing|Type 2 · West facing", planTabs.join(", "));
  await page.locator(".plans__tabs [role='tab']").nth(2).click();
  check("Origin plan tab switches", (await page.locator("#plan-panel img").getAttribute("alt"))?.includes("Type 2 West facing"));
  check("Origin has no separate facings section", (await page.locator(".facing").count()) === 0);
  await page.locator(".plans__tabs [role='tab']").nth(0).click();
  check("Origin master plan is the client's layout with the plot table", (await page.locator("#plan-panel img").getAttribute("src"))?.includes("plan-master") && (await page.locator("#plan-panel img").getAttribute("width")) === "1848");
  const clubSrcs = await page.locator("img").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
  check("Origin clubhouse uses the HD brochure image everywhere", clubSrcs.filter((s) => s.includes("clubhouse-front")).length >= 3 && !clubSrcs.some((s) => /squarefoot-origin(%2F|\/)clubhouse\.jpg/.test(s)));
  check("Origin shows its TG RERA number", (await page.locator(".meta-line").innerText()).includes("TG RERA No. P02400010710"));
  check("Origin lists RGI Airport at 25 mins", (await page.locator(".dist").innerText()).replace(/\s+/g, " ").includes("RGI Airport"));
  check("Project map is pinned on the site", (await page.locator(".map iframe").getAttribute("src"))?.includes("q=17.246768%2C78.590807"));
  check("Origin exploration has 5 real views", (await page.locator(".exp__layer").count()) === 5);
  // Our own images only (the footer map's tiles come from OpenStreetMap).
  const srcs = [...new Set(await page.locator("img").evaluateAll((els) => els.map((e) => e.getAttribute("src")).filter((s) => s && !/^https?:/.test(s))))];
  const bad = [];
  for (const s of srcs) {
    const r = await fetch(new URL(s, BASE));
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) bad.push(`${r.status} ${s}`);
  }
  check(`Every Origin page image serves (${srcs.length})`, srcs.length >= 15 && bad.length === 0, bad.slice(0, 3).join(" | "));
  // The header hides while scrolling down; return to the top so it is back in view.
  await page.evaluate(() => (window.__lenis ? window.__lenis.scrollTo(0, { immediate: true, force: true }) : window.scrollTo(0, 0)));
  await sleep(1000);
  await page.getByRole("button", { name: "Show projects" }).click();
  check("Nav dropdown: every project has a thumbnail", (await page.locator("#nav-projects .nav__thumb").evaluateAll((els) => els.every((e) => e.querySelector("img, svg")))) === true);
  await page.keyboard.press("Escape");

  // Home
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await ready(page);
  check("Desktop uses pinned sequences", await page.evaluate(() => document.documentElement.classList.contains("pin")));
  check("Header links sit in a readable capsule over the hero", (await page.locator(".nav").evaluate((el) => getComputedStyle(el).backgroundColor)) !== "rgba(0, 0, 0, 0)");
  const collageCaps = await page.locator(".collage__item figcaption").allTextContents();
  check("Opening images come from our current projects", new Set(collageCaps.map((c) => c.split(" · ")[0])).size === 3 && !collageCaps.some((c) => c.includes("Trans Elite")), collageCaps.join(", "));
  const railNames = (await page.locator(".prail__card h3").allTextContents()).map((t) => t.trim());
  check("Home shows our three projects side by side", railNames.join("|") === "Squarefoot Origin|The Urban Ranch|The Square", railNames.join(", "));
  check("Old banner, master-plan and single-project sections are gone", (await page.locator(".discover, .explore, .hseq").count()) === 0);
  check("Header has no separate Contact link (Enquire now covers it)", (await page.locator(".nav .nav__link", { hasText: /^Contact$/ }).count()) === 0 && (await page.locator(".header__cta").getAttribute("href")) === "/contact");
  check("Hero bottom row is trimmed (no scroll link or caption)", (await page.locator(".hero__meta a, .hero__caption").count()) === 0);
  {
    const links = await page.locator(".hero__links").boundingBox();
    const bottom = await page.locator(".hero__bottom").boundingBox();
    check("Hero buttons never overlap the bottom row", Boolean(links && bottom) && links.y + links.height <= bottom.y, `${links?.y}+${links?.height} vs ${bottom?.y}`);
  }
  const navOrder = await page.$$eval("#nav-projects a", (as) => as.map((a) => `${a.querySelector("strong").textContent}:${a.querySelector(".nav__tag").textContent}`).join("|"));
  check(
    "Menu lists ongoing Origin, Urban Ranch, The Square, then completed Challa Elite, Trans Elite, Trans Arcade",
    navOrder === "Squarefoot Origin:Ongoing|The Urban Ranch:Ongoing|The Square:Ongoing|Challa Elite:Completed|Trans Elite:Completed|Trans Arcade:Completed",
    navOrder,
  );
  const rera = await page.$$eval("#nav-projects a", (as) => as.map((a) => `${a.querySelector("strong").textContent}:${a.querySelector(".nav__rera")?.getAttribute("title") ?? "-"}`).join("|"));
  check(
    "Menu marks the three ongoing projects 'RERA approved' with their numbers",
    rera === "Squarefoot Origin:TG RERA No. P02400010710|The Urban Ranch:TG RERA No. P02400009631|The Square:TS RERA No. P02400005775|Challa Elite:-|Trans Elite:-|Trans Arcade:-",
    rera,
  );
  {
    await page.locator(".nav__chev").click();
    await sleep(500);
    const tag = page.locator("#nav-projects .nav__rera").first();
    check("'RERA approved' is shown small in the open menu", (await tag.isVisible()) && (await tag.innerText()).split("\n")[0].trim().toUpperCase() === "RERA APPROVED" && (await tag.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))) < 11);
    await page.locator(".nav__chev").click();
    await page.mouse.move(700, 600);
    await sleep(400);
  }
  const railTop = await page.evaluate(() => document.querySelector(".prail").getBoundingClientRect().top + window.scrollY);
  await toY(page, railTop + 2);
  await sleep(1500);
  const trackX = () => page.locator(".prail__track").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  const x0 = await trackX();
  await page.locator(".prail .harrows").getByRole("button", { name: "Next" }).click();
  await sleep(2600);
  const x1 = await trackX();
  check("Projects move sideways as you scroll; the arrow steps to the next one", x1 < x0 - 200, `${x0} → ${x1}`);
  check("Sliding rows show a scroll hint", (await page.locator(".prail .harrows__hint").innerText()).toUpperCase().includes("SCROLL"));
  check("Delivered projects are text cards, not images", (await page.locator(".reel__card img").count()) === 0 && (await page.locator(".reel__info").count()) === 4);
  check("Home page has no brochure download button (footer link only)", (await page.locator("main").getByText(/download brochure/i).count()) === 0 && (await page.locator("footer").getByRole("link", { name: "Download brochures" }).getAttribute("href")) === "/brochures");
  check("Home closing offers Enquire now (contact page)", (await page.locator(".closing").getByRole("link", { name: /Enquire now/ }).getAttribute("href")) === "/contact");
  const footer = page.locator("footer");
  const mapPins = await page.locator(".fmap__pin:not(.fmap__pin--airport)").evaluateAll((els) => els.map((e) => `${e.textContent}>${e.getAttribute("href")}`));
  check("Footer map shows all six projects, each linking to its Google Maps pin", mapPins.length === 6 && mapPins.every((t) => /maps\.app\.goo\.gl\//.test(t)), mapPins.map((t) => t.split(">")[0]).join(", "));
  check("Footer lists Trans Arcade", (await footer.getByRole("link", { name: "Trans Arcade", exact: true }).count()) === 1);
  check("Footer has no RERA number", !/RERA No/.test(await footer.innerText()));
  check("Footer contact lists the phone and email", (await footer.locator('a[href="tel:+918978889519"]').innerText()) === "+91 8978889519" && (await footer.locator('a[href="mailto:info@sftrealty.in"]').innerText()) === "info@sftrealty.in");
  check("Only one 'Enquire now' at the end of the page (none in the footer)", (await footer.getByRole("link", { name: /Enquire now/ }).count()) === 0);
  check("Back to top is a bold button", (await footer.locator(".footer__totop").evaluate((el) => +getComputedStyle(el).fontWeight)) >= 600);

  // Contact form
  await page.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  const main = page.locator("main");
  await sleep(2600);
  const listed = (await main.locator('input[name="project"]').evaluateAll((els) => els.map((e) => e.closest("label").innerText.trim()))).join("|");
  check("Interested project: The Urban Ranch, The Square, Squarefoot Origin only", listed === "The Urban Ranch|The Square|Squarefoot Origin", listed);
  const asked = (await main.locator("fieldset.choices legend").allInnerTexts()).map((t) => t.replace(/\s*\*\s*$/, "").trim()).join("|");
  check("Questions asked: project, property, purpose, budget, timeline, interaction", asked.toLowerCase() === "interested project|property preference|purpose of purchase|budget|purchase timeline|preferred interaction", asked);
  const opts = (name) => main.locator(`input[name="${name}"]`).evaluateAll((els) => els.map((e) => e.closest("label").innerText.trim()).join("|"));
  check("Choices as supplied", (await opts("propertyType")) === "Ready to move in|Under construction" && (await opts("purpose")) === "Self-use|Investment" && (await opts("budget")) === "₹3.5 – 4 Cr|₹4 – 5 Cr|Above ₹5 Cr" && (await opts("timeline")) === "Immediate|Within 3 months|Within 6 months|Just exploring" && (await opts("contactVia")) === "Phone call|WhatsApp", [await opts("budget"), await opts("timeline")].join(" / "));
  const leadsAtContact = leadCount();
  await answerRequirements(main, "The Square");
  await main.getByLabel(/Full name/).fill("Contact Tester");
  await main.getByLabel(/Mobile number/).fill("9123456780");
  await main.getByLabel(/^Email/).fill("contact@example.com");
  await main.getByLabel(/Message/).fill("Please call me.");
  await main.locator("label.check").click();
  await main.getByRole("button", { name: /Send enquiry/ }).click();
  await main.getByText("We have received your enquiry").waitFor({ timeout: 10000 });
  {
    const lead = JSON.parse(fs.readFileSync(LEADS, "utf8").trim().split("\n").pop());
    check("Contact form submits with genuine success, saving the answers", leadCount() === leadsAtContact + 1 && lead.source === "contact-page" && lead.project === "the-square" && lead.budget === "4-5cr" && lead.timeline === "3-months" && lead.propertyType === "under-construction", JSON.stringify(lead).slice(0, 200));
  }
  await page.goto(`${BASE}/contact?project=trans-elite`, { waitUntil: "networkidle" });
  await sleep(1500);
  check("Enquire now from the Trans Elite page keeps Trans Elite selected", (await chosenProject(main)) === "trans-elite");

  // Every internal link on every page resolves
  const seen = new Set();
  for (const p of ["/", "/about", "/projects", "/contact", "/projects/the-square", "/projects/the-urban-ranch", "/projects/squarefoot-origin", "/projects/trans-elite"]) {
    await page.goto(BASE + p, { waitUntil: "domcontentloaded" });
    for (const href of await page.$$eval("a[href^='/']", (as) => as.map((a) => a.getAttribute("href")))) seen.add(href.split("#")[0].split("?")[0]);
  }
  const broken = [];
  for (const href of seen) {
    const r = await fetch(BASE + href, { redirect: "manual" });
    if (r.status >= 400) broken.push(`${href} ${r.status}`);
  }
  check(`All ${seen.size} internal links resolve`, broken.length === 0, broken.join(", "));
  await ctx.close();
}

// Mobile: menu + touch
for (const dev of ["iPhone 13", "Pixel 7", "iPad Mini", "iPad Pro 11 landscape"]) {
  const ctx = await browser.newContext({ ...devices[dev] });
  await ctx.addInitScript(() => (window.__sfNoAutoplay = true));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(`${dev}: ${e.message}`));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`${dev}: no horizontal overflow`, overflow <= 0, `${overflow}px`);
  await ready(page);
  check(`${dev}: no pinned scroll sequences on touch`, !(await page.evaluate(() => document.documentElement.classList.contains("pin"))));
  // The projects row swipes natively on touch; the arrows step through it too.
  await page.locator(".prail").scrollIntoViewIfNeeded();
  await sleep(500);
  const sl0 = await page.locator(".prail__track").evaluate((el) => el.scrollLeft);
  await page.locator(".prail .harrows").getByRole("button", { name: "Next" }).click();
  await sleep(1200);
  const sl1 = await page.locator(".prail__track").evaluate((el) => el.scrollLeft);
  check(`${dev}: projects row arrows scroll sideways`, sl1 > sl0 + 100, `${sl0} → ${sl1}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(400);
  const burger = page.getByRole("button", { name: /^Menu$/ });
  if (await burger.isVisible()) {
    await burger.click();
    await sleep(900);
    check(`${dev}: mobile menu marks the three ongoing projects RERA approved`, (await page.locator("#mobile-menu .mobile-menu__rera").count()) === 3 && (await page.locator("#mobile-menu .mobile-menu__rera").first().isVisible()));
    await page.locator("#mobile-menu").getByRole("link", { name: /About/ }).click();
    await page.waitForURL("**/about");
    check(`${dev}: mobile menu navigates`, page.url().endsWith("/about"));
  } else {
    check(`${dev}: desktop nav visible`, await page.locator(".nav").isVisible());
  }
  await page.goto(`${BASE}/contact?project=challa-elite`, { waitUntil: "networkidle" });
  const box = await page.locator(".contact__form").boundingBox();
  const vp = page.viewportSize();
  check(`${dev}: enquiry form fits viewport`, Boolean(box) && box.x >= 0 && box.x + box.width <= vp.width + 1, `${box?.x}+${box?.width}/${vp.width}`);
  await ctx.close();
}
// Footer map on phones: every project's name shows, and no two names overlap.
for (const dev of ["iPhone SE", "iPhone 13", "Pixel 7"]) {
  const ctx = await browser.newContext({ ...devices[dev] });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/about`, { waitUntil: "load" });
  await page.locator(".fmap").scrollIntoViewIfNeeded();
  await sleep(1500);
  const r = await page.evaluate(() => {
    const map = document.querySelector(".fmap").getBoundingClientRect();
    const boxes = [...document.querySelectorAll(".fmap__name")].map((e) => e.getBoundingClientRect());
    const names = [...document.querySelectorAll(".fmap__name a")].map((a) => a.textContent.trim());
    let overlaps = 0;
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => (overlaps += a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom ? 1 : 0)));
    const inside = boxes.every((b) => b.left >= map.left && b.right <= map.right && b.top >= map.top && b.bottom <= map.bottom);
    return { names, overlaps, inside };
  });
  const want = ["Squarefoot Origin", "The Urban Ranch", "The Square", "Challa Elite", "Trans Elite", "Trans Arcade", "RGI Airport"];
  check(`${dev}: footer map shows every name, inside the map, none overlapping`, want.every((n) => r.names.includes(n)) && r.overlaps === 0 && r.inside, JSON.stringify(r));
  await ctx.close();
}
// Phones: tighter spacing between sections; co-founder paragraphs end on a left-aligned line.
{
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/about`, { waitUntil: "load" });
  const r = await page.evaluate(() => ({
    gap: getComputedStyle(document.documentElement).getPropertyValue("--section-y").trim(),
    last: getComputedStyle(document.querySelector(".founder__bio")).textAlignLast,
  }));
  check("Phones: 44px section spacing", r.gap === "44px", r.gap);
  check("About: co-founder paragraphs' last line starts at the left", r.last === "left", r.last);
  await ctx.close();
}
// Step controls, autoplay and project hover (desktop)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  await page.goto(`${BASE}/projects/squarefoot-origin`, { waitUntil: "networkidle" });
  await ready(page);
  await page.mouse.move(700, 300);
  const toSection = async (sel, f) => {
    const y = await page.evaluate(([sel, f]) => { const el = document.querySelector(sel); return el.getBoundingClientRect().top + scrollY + f * (el.offsetHeight - innerHeight); }, [sel, f]);
    await page.evaluate((y) => window.__lenis.scrollTo(y, { immediate: true, force: true }), y);
    await sleep(1600);
  };
  await toSection(".slides", 0.02);
  await page.locator(".slides__item").first().locator(".seqnav__n").nth(2).click();
  await sleep(2400);
  const third = await page.locator(".slides__item").nth(2).boundingBox();
  check("Feature numbers 01 / 02 / 03 are clickable", Boolean(third) && third.x < 200, String(third?.x));
  await toSection(".explore", 0.27);
  const t0 = (await page.locator(".exp__title").innerText()).trim();
  await page.locator(".exp__row .seqnav__arrow[aria-label='Next']").click();
  await sleep(2400);
  const t1 = (await page.locator(".exp__title").innerText()).trim();
  check("Exploration has working arrows", t0 !== t1, `${t0} → ${t1}`);
  await page.locator(".exp__rail .seqnav__n").nth(0).click();
  await sleep(2400);
  check("Exploration numbers jump to a view", (await page.locator(".exp__title").innerText()).trim() === "The community");
  // Autoplay: no input for a few seconds → ring appears, then the next view
  await sleep(2000);
  check("Autoplay ring shows while idle", (await page.locator(".explore[data-autoplay-armed]").count()) === 1);
  await sleep(5200);
  const t2 = (await page.locator(".exp__title").innerText()).trim();
  check("Autoplay moves to the next view after ~6 s idle", t2 === "The entrance", t2);
  await page.mouse.move(650, 320);
  await sleep(300);
  check("Moving the mouse cancels the countdown", (await page.locator("[data-autoplay-armed]").count()) === 0);
  // Project hover: label pill over the card
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await ready(page);
  await toSection(".prail", 0.02);
  await page.mouse.move(560, 420);
  await sleep(900);
  check("Hovering a project shows the 'View project' label", (await page.locator(".cursor.is-on").innerText()).toUpperCase().includes("VIEW PROJECT"));
  await ctx.close();
}

await browser.close();
check("No uncaught page errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
