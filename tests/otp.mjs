// SMS code (OTP) checks against a running server that has MSG91 set up, pointed at a local
// stand-in for MSG91 that this script runs (no real SMS is sent). Start the server with:
//   MSG91_AUTHKEY=test-authkey MSG91_OTP_TEMPLATE=test-template SMS_API_BASE=http://127.0.0.1:3199 \
//   LEADS_FILE=/tmp/otp-leads.jsonl BROCHURE_TOKEN_SECRET=... npx next start -p 3101
// then: BASE=http://localhost:3101 LEADS_FILE=/tmp/otp-leads.jsonl node tests/otp.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:3101";
const LEADS = process.env.LEADS_FILE ?? "data/leads.jsonl";
const SHOTS = process.env.SHOTS; // optional folder for screenshots of the code screen
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const leads = () => (fs.existsSync(LEADS) ? fs.readFileSync(LEADS, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const lastLead = () => leads().at(-1);

// ---------- Stand-in for MSG91's SendOTP (POST /api/v5/otp), answering as its specification shows ----------
const sms = [];
let mode = "ok";
const standin = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const u = new URL(req.url, "http://x");
    sms.push({ method: req.method, path: u.pathname, q: Object.fromEntries(u.searchParams), authkey: req.headers.authkey, type: req.headers["content-type"], body });
    const send = (status, data) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (mode === "bad-key") return send(401, { message: "Invalid authkey", type: "error", code: "201" });
    if (mode === "bad-template") return send(200, { message: "The provided flow ID or template ID is invalid.", type: "error" });
    send(200, { request_id: crypto.randomBytes(12).toString("hex"), type: "success" });
  });
});
await new Promise((r) => standin.listen(Number(process.env.MSG91_STANDIN_PORT ?? 3199), "127.0.0.1", r));
const codeFor = (mobile) => [...sms].reverse().find((s) => s.q.mobile === mobile)?.q.otp;

// Numbers and visitor addresses unique to this run, so a re-run against the same server starts clean.
const RUN = String(crypto.randomInt(0, 1e6)).padStart(6, "0");
const ph = (n) => `98${RUN}${String(n).padStart(2, "0")}`; // as typed
const msisdn = (n) => `91${ph(n)}`; // as sent to MSG91
const pretty = (n) => `+91 ${ph(n).slice(0, 5)} ${ph(n).slice(5)}`; // as shown on the code screen
const NET = crypto.randomInt(10, 250);
let ipN = 0;
const post = (body, headers = {}) =>
  fetch(`${BASE}/api/enquiry`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE, "x-forwarded-for": `10.${NET}.${Math.floor(ipN / 200)}.${ipN++ % 200}`, ...headers },
    body: JSON.stringify(body),
  });
const valid = (over = {}) => ({
  kind: "brochure",
  brochures: ["the-urban-ranch"],
  name: "Code Tester",
  email: "code.tester@example.com",
  phone: ph(1),
  project: "the-urban-ranch",
  propertyType: "ready",
  purpose: "self-use",
  budget: "above-5cr",
  timeline: "immediate",
  contactVia: "call",
  consent: true,
  source: "otp-test",
  startedAt: Date.now() - 10_000,
  submissionId: crypto.randomUUID(),
  ...over,
});
const again = (b, over = {}) => ({ ...b, submissionId: crypto.randomUUID(), ...over });

// ---------- Server rules ----------
{
  const before = leads().length;
  const b = valid();
  const r = await post(b);
  const j = await r.json();
  const s = sms.at(-1);
  check("Enquiry without a code: the server sends one and asks for it", r.status === 200 && j.ok === false && j.otp?.to === pretty(1) && j.otp.length === 6 && j.otp.resendIn === 30 && typeof j.otp.challenge === "string", JSON.stringify(j).slice(0, 160));
  check("Nothing saved and no brochure link before the code", leads().length === before && !j.downloads && !JSON.stringify(j).includes("/api/brochure/"));
  check("Code request matches MSG91's SendOTP spec", sms.length === 1 && s.method === "POST" && s.path === "/api/v5/otp" && s.authkey === "test-authkey" && s.q.template_id === "test-template" && s.q.mobile === msisdn(1) && /^\d{6}$/.test(s.q.otp) && s.q.otp_length === "6" && s.q.otp_expiry === "10" && s.type === "application/json", JSON.stringify({ ...s, q: { ...s.q, otp: "******" } }));
  check("The code is never sent back to the browser", !JSON.stringify(j).includes(s.q.otp));

  const r2 = await post(again(b));
  const j2 = await r2.json();
  check("Same request again shortly after: same code, no second SMS", j2.otp?.challenge === j.otp.challenge && sms.length === 1 && j2.otp.resendIn <= 30);
  const r3 = await post(again(b, { otpResend: true }));
  check("A new code within 30 seconds: asked to wait, no SMS", r3.status === 429 && /Please wait \d+ seconds/.test((await r3.json()).error) && sms.length === 1);

  const code = s.q.otp;
  const wrong = code === "000000" ? "111111" : "000000";
  const r4 = await post(again(b, { otp: wrong, otpChallenge: j.otp.challenge }));
  const j4 = await r4.json();
  check("Wrong code: refused with tries left, nothing saved", r4.status === 422 && j4.fields?.otp === "That code is not right. 4 tries left." && leads().length === before, JSON.stringify(j4));
  const r5 = await post(again(b, { phone: ph(2), otp: code, otpChallenge: j.otp.challenge }));
  check("A code sent to one number does not work for another", r5.status === 422 && /expired/.test((await r5.json()).fields?.otp ?? ""));
  const [p1, p2] = j.otp.challenge.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p1, "base64url")), ph: `+${msisdn(1)}` })).toString("base64url") + "x." + p2;
  const r6 = await post(again(b, { otp: code, otpChallenge: forged }));
  check("A tampered code ticket is refused", r6.status === 422);

  const r7 = await post(again(b, { otp: code, otpChallenge: j.otp.challenge }));
  const j7 = await r7.json();
  const cookie = r7.headers.getSetCookie().find((c) => c.startsWith("sf_mobile_verified=")) ?? "";
  const lead = lastLead();
  check("Right code: enquiry saved, brochure link given", r7.status === 200 && j7.ok === true && j7.downloads?.length === 1 && leads().length === before + 1, JSON.stringify(j7).slice(0, 120));
  check("Lead says the mobile number was verified", lead.mobileCheck === "verified" && lead.phone === `+${msisdn(1)}` && !JSON.stringify(lead).includes(code));
  check("Verified-number cookie is httpOnly and kept to the API", /;\s*HttpOnly/i.test(cookie) && /;\s*Path=\/api(;|$)/i.test(cookie) && /;\s*SameSite=Lax/i.test(cookie), cookie.replace(/^([^=]+=)[^;]*/, "$1…"));
  const r8 = await post(again(b, { otp: code, otpChallenge: j.otp.challenge }));
  check("A code works only once", r8.status === 422);

  const vc = cookie.split(";")[0];
  const n = sms.length;
  const r9 = await post(valid({ kind: "contact", brochures: undefined, project: "the-square" }), { cookie: vc });
  check("Same browser, same number within hours: no new code needed", (await r9.json()).ok === true && sms.length === n && lastLead().mobileCheck === "verified");
  const r10 = await post(valid({ kind: "contact", brochures: undefined, project: "the-square", phone: ph(3) }), { cookie: vc });
  check("…but a different number still needs its own code", (await r10.json()).otp?.to === pretty(3) && sms.length === n + 1);
}
{
  const b = valid({ phone: ph(4), kind: "contact", brochures: undefined });
  const j = await (await post(b)).json();
  const code = codeFor(msisdn(4));
  const wrong = code === "000000" ? "111111" : "000000";
  let last;
  for (let i = 0; i < 5; i++) last = await (await post(again(b, { otp: wrong, otpChallenge: j.otp.challenge }))).json();
  const after = await (await post(again(b, { otp: code, otpChallenge: j.otp.challenge }))).json();
  check("Five wrong tries: that code stops working, even the right one", last.fields?.otp === "That code is not right. Please ask for a new code." && after.fields?.otp === "Too many tries. Please ask for a new code.", `${last.fields?.otp} / ${after.fields?.otp}`);
}
{
  const n = sms.length;
  const before = leads().length;
  const r = await post(valid({ phone: ph(5), budget: "" }));
  check("Unanswered questions are refused before any SMS is sent", r.status === 422 && (await r.json()).fields?.budget && sms.length === n && leads().length === before);
  const r2 = await post(valid({ phone: "+44 7700 900123", kind: "contact", brochures: undefined }));
  check("International number: no SMS (codes go to Indian mobiles), enquiry saved and marked", (await r2.json()).ok === true && sms.length === n && lastLead().mobileCheck === "international");
}
{
  mode = "bad-key";
  const r = await post(valid({ phone: ph(6), kind: "contact", brochures: undefined }));
  const j = await r.json();
  check("MSG91 refuses (wrong authkey): enquiry still saved, marked unchecked with MSG91's reason", j.ok === true && lastLead().mobileCheck === "send-failed" && lastLead().mobileCheckDetail === "MSG91: Invalid authkey", JSON.stringify(lastLead()).slice(-120));
  mode = "bad-template";
  await post(valid({ phone: ph(7), kind: "contact", brochures: undefined }));
  check("MSG91 error with HTTP 200 (wrong template ID) is treated as not sent", lastLead().mobileCheck === "send-failed" && /template ID is invalid/.test(lastLead().mobileCheckDetail ?? ""), lastLead().mobileCheckDetail);
  mode = "ok";
}

// ---------- In the browser ----------
const browser = await chromium.launch();
const errors = [];
const closedPopup = async (opts) => {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => localStorage.setItem("sf-enquiry-popup", JSON.stringify({ closed: Date.now() })));
  return ctx;
};
const ready = async (page) => {
  await page.waitForFunction(() => window.__sfReady === true, null, { timeout: 15000 });
  await sleep(1800);
};
const answer = async (scope, project) => {
  if (project) await scope.getByRole("radio", { name: project, exact: true }).check();
  for (const a of ["Ready to move in", "Investment", "Above ₹5 Cr", "Immediate", "Phone call"]) await scope.getByRole("radio", { name: a, exact: true }).check();
  await scope.getByRole("button", { name: /Next: your details/ }).click();
};
const details = async (scope, name, phone) => {
  await scope.getByLabel(/Full name/).fill(name);
  await scope.getByLabel(/Mobile number/).fill(phone);
  await scope.getByLabel(/^Email/).fill("browser.tester@example.com");
  await scope.locator("label.check").click();
};

// Contact page: details, then the code
{
  const ctx = await closedPopup({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { "x-forwarded-for": `10.${NET}.250.1` } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/contact`, { waitUntil: "networkidle" });
  await ready(page);
  const main = page.locator("main");
  await answer(main, "The Square");
  await details(main, "Contact Coder", ph(11));
  await sleep(2600);
  const before = leads().length;
  await main.getByRole("button", { name: /Send enquiry/ }).click();
  await main.locator('form[data-step="3"]').waitFor({ timeout: 10000 });
  check("Contact: after the details, the last step asks for the SMS code", (await main.getByText("Last step").count()) === 1 && (await main.getByText(/We have sent a 6-digit code by SMS to/).innerText()).includes(pretty(11)) && leads().length === before);
  check("Contact: the code box suits phone keyboards and SMS autofill", (await main.getByLabel(/SMS code/).getAttribute("autocomplete")) === "one-time-code" && (await main.getByLabel(/SMS code/).getAttribute("inputmode")) === "numeric");
  check("Contact: 'Send a new code' waits 30 seconds first", await main.getByRole("button", { name: /Send a new code in \d+s/ }).isDisabled());
  check("Contact: no thank-you yet", (await main.getByText("We have received your enquiry").count()) === 0);
  if (SHOTS) {
    await main.locator("form").scrollIntoViewIfNeeded();
    await page.mouse.move(5, 5);
    await sleep(500);
    await main.locator("form").screenshot({ path: `${SHOTS}/otp-contact.png` });
  }
  await main.getByLabel(/SMS code/).fill("12");
  await main.getByRole("button", { name: /Verify and send enquiry/ }).click();
  check("Contact: a short code is caught in the browser", (await main.getByText("Please enter the 6-digit code.").count()) === 1);
  const code = codeFor(msisdn(11));
  await main.getByLabel(/SMS code/).fill(code === "000000" ? "111111" : "000000");
  await main.getByRole("button", { name: /Verify and send enquiry/ }).click();
  await main.getByText(/That code is not right/).waitFor({ timeout: 10000 });
  check("Contact: a wrong code shows under the box, nothing saved", (await main.getByText("That code is not right. 4 tries left.").count()) === 1 && leads().length === before);
  await main.getByLabel(/SMS code/).fill(code);
  await main.getByRole("button", { name: /Verify and send enquiry/ }).click();
  await main.getByText("We have received your enquiry").waitFor({ timeout: 10000 });
  const lead = lastLead();
  check("Contact: the right code sends the enquiry, saved as verified with the answers", leads().length === before + 1 && lead.mobileCheck === "verified" && lead.phone === `+${msisdn(11)}` && lead.budget === "above-5cr" && lead.source === "contact-page");
  await ctx.close();
}

// Brochures page: no download before the code; Back and Change number; a second brochure needs no new code
{
  const ctx = await closedPopup({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, extraHTTPHeaders: { "x-forwarded-for": `10.${NET}.250.2` } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/brochures?project=the-urban-ranch`, { waitUntil: "networkidle" });
  await ready(page);
  await answer(page);
  await details(page, "Brochure Coder", ph(12));
  await sleep(2600);
  await page.getByRole("button", { name: /Get the brochure/ }).click();
  await page.locator('form[data-step="3"]').waitFor({ timeout: 10000 });
  check("Brochure: code asked before any download", (await page.locator('a[href*="/api/brochure/"], a[download]').count()) === 0 && (await page.getByRole("button", { name: /Verify and get the brochure/ }).count()) === 1);
  const sent = sms.length;
  await page.getByRole("button", { name: /Back/ }).click();
  check("Brochure: Back shows the details again, still filled in", (await page.locator('form[data-step="2"]').count()) === 1 && (await page.getByLabel(/Full name/).inputValue()) === "Brochure Coder");
  await page.getByRole("button", { name: /Get the brochure/ }).click();
  await page.locator('form[data-step="3"]').waitFor({ timeout: 10000 });
  check("Brochure: sending again shortly after does not send a second SMS", sms.length === sent);
  await page.getByRole("button", { name: "Change number" }).click();
  await page.getByLabel(/Mobile number/).fill(ph(13));
  await page.getByRole("button", { name: /Get the brochure/ }).click();
  await page.locator('form[data-step="3"]').waitFor({ timeout: 10000 });
  check("Brochure: a changed number gets its own code", sms.length === sent + 1 && (await page.getByText(/sent a 6-digit code by SMS to/).innerText()).includes(pretty(13)));
  await page.getByLabel(/SMS code/).fill(codeFor(msisdn(13)));
  await page.getByRole("button", { name: /Verify and get the brochure/ }).click();
  await page.getByRole("heading", { name: "Your brochure is ready." }).waitFor({ timeout: 10000 });
  check("Brochure: the right code unlocks the download", (await page.locator(".bro-dl a").count()) === 1 && lastLead().mobileCheck === "verified");
  await page.getByRole("button", { name: "Get another brochure" }).click();
  await page.getByRole("checkbox", { name: /The Square brochure/ }).check();
  await page.getByRole("button", { name: /Next: your details/ }).click();
  const n = sms.length;
  await page.getByRole("button", { name: /Get the brochures/ }).click();
  await page.getByRole("heading", { name: "Your brochures are ready." }).waitFor({ timeout: 10000 });
  check("Brochure: another brochure soon after needs no new code", sms.length === n && (await page.locator(".bro-dl a").count()) === 2);
  await ctx.close();
}

// The first-visit pop-up on a phone: the code step fits and works
{
  const ctx = await browser.newContext({ ...devices["iPhone 13"], extraHTTPHeaders: { "x-forwarded-for": `10.${NET}.250.3` } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`pop-up: ${e.message}`));
  const dialog = page.getByRole("dialog", { name: /Let's find your new home/ });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await dialog.waitFor({ timeout: 20000 });
  await answer(dialog, "The Urban Ranch");
  await details(dialog, "Popup Coder", ph(14));
  await sleep(2600);
  await dialog.getByRole("button", { name: /Send enquiry/ }).click();
  await dialog.locator('form[data-step="3"]').waitFor({ timeout: 10000 });
  const vp = page.viewportSize();
  const card = await page.locator(".epop__card").boundingBox();
  check("Pop-up (phone): the code step fits the screen", card.x >= 0 && card.x + card.width <= vp.width + 0.5 && card.y + card.height <= vp.height + 0.5, JSON.stringify(card));
  if (SHOTS) {
    await sleep(400);
    await page.screenshot({ path: `${SHOTS}/otp-popup-phone.png` });
  }
  await dialog.getByLabel(/SMS code/).fill(codeFor(msisdn(14)));
  await dialog.getByRole("button", { name: /Verify and send enquiry/ }).click();
  // The dialog takes the thank-you as its title once the enquiry is in.
  await page.getByRole("dialog").getByRole("heading", { name: "Thank you." }).waitFor({ timeout: 10000 });
  check("Pop-up: the right code sends the enquiry", lastLead().mobileCheck === "verified" && lastLead().phone === `+${msisdn(14)}`);
  await ctx.close();
}
await browser.close();
check("No uncaught page errors", errors.length === 0, errors.slice(0, 3).join(" | "));

// MSG91 cannot be reached: the enquiry is still saved, marked unchecked
await new Promise((r) => standin.close(r));
{
  const j = await (await post(valid({ phone: ph(8), kind: "contact", brochures: undefined }))).json();
  check("MSG91 unreachable: enquiry still saved, marked unchecked", j.ok === true && lastLead().mobileCheck === "send-failed" && lastLead().mobileCheckDetail === "could not reach MSG91", lastLead().mobileCheckDetail);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
