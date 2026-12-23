import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { validateEnquiry } from "@/lib/validation";
import { deliverLead, CONSENT_TEXT, type Lead } from "@/lib/leads";
import { getBrochure } from "@/lib/brochures";
import { rateLimited, previousSubmission, rememberSubmission } from "@/lib/rateLimit";
import { checkMobile, VERIFIED_COOKIE, VERIFIED_TTL_S } from "@/lib/otp";
import {
  createToken,
  unlockedFromCookie,
  ACCESS_COOKIE,
  ACCESS_TTL_S,
  DOWNLOAD_TTL_S,
} from "@/lib/tokens";

export const runtime = "nodejs";

const MIN_FILL_MS = 2500;

function clientIp(req: NextRequest) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

export async function POST(req: NextRequest) {
  // Same-origin check: browsers always send Origin on POST fetches.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({ ok: false, error: "Invalid origin." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  // Duplicate submission (double click, retry): return the original outcome.
  const submissionId = typeof body.submissionId === "string" ? body.submissionId.slice(0, 64) : "";
  if (submissionId) {
    const prev = previousSubmission(submissionId);
    if (prev) return NextResponse.json(prev);
  }

  // Spam protection: honeypot + minimum time to fill + rate limit.
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ ok: false, error: "Your enquiry could not be sent." }, { status: 400 });
  }
  const startedAt = Number(body.startedAt);
  if (!Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FILL_MS) {
    return NextResponse.json({ ok: false, error: "That was quick! Please check your details and try again." }, { status: 400 });
  }
  const ip = clientIp(req);
  if (rateLimited(ip, 12)) {
    return NextResponse.json({ ok: false, error: "Too many requests. Please try again in a few minutes." }, { status: 429 });
  }

  const parsed = validateEnquiry(body);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: "Please check the highlighted fields.", fields: parsed.errors }, { status: 422 });
  }
  const data = parsed.data;

  // Every brochure asked for must be on the server, or nothing is unlocked.
  const brochures = (data.brochures ?? []).map((slug) => getBrochure(slug));
  if (data.kind === "brochure" && (!brochures.length || brochures.some((b) => !b))) {
    return NextResponse.json({ ok: false, error: "This brochure is not available right now. Please call us and we will send it to you." }, { status: 404 });
  }

  // The visitor's mobile number: checked by SMS code when that is switched on.
  const mobile = await checkMobile({ phone: data.phone, body, ip, cookie: req.cookies.get(VERIFIED_COOKIE)?.value });
  if (!mobile.done) return NextResponse.json(mobile.payload, { status: mobile.status });

  const now = new Date().toISOString();
  const lead: Lead = {
    ...data,
    mobileCheck: mobile.check,
    mobileCheckDetail: mobile.detail,
    id: crypto.randomUUID(),
    timestamp: now,
    consentText: CONSENT_TEXT,
    consentAt: now,
    ip,
    userAgent: req.headers.get("user-agent")?.slice(0, 200) ?? undefined,
    page: typeof body.page === "string" ? body.page.slice(0, 200) : undefined,
  };

  const delivery = await deliverLead(lead);
  if (!delivery.accepted) {
    return NextResponse.json(
      { ok: false, error: "Something went wrong. Please try again or call us directly." },
      { status: 502 },
    );
  }

  const payload: Record<string, unknown> = { ok: true, id: lead.id };
  const unlockedNow = brochures.filter((b) => b !== undefined);
  const cookies: { name: string; value: string; path: string; maxAge: number }[] = [];
  // Number checked: no new code for it from this browser for the next few hours.
  if (mobile.cookie) cookies.push({ name: VERIFIED_COOKIE, value: mobile.cookie, path: "/api", maxAge: VERIFIED_TTL_S });

  if (unlockedNow.length) {
    // One short-lived link per brochure, plus a session cookie so the links keep working if reopened.
    const downloads = unlockedNow.map((b) => ({
      slug: b.slug,
      title: b.title,
      project: b.project,
      pages: b.pages,
      bytes: b.bytes,
      downloadName: b.downloadName,
      url: `/api/brochure/${b.slug}?token=${encodeURIComponent(createToken({ p: b.slug }, DOWNLOAD_TTL_S))}`,
    }));
    payload.downloads = downloads;
    payload.downloadUrl = downloads[0].url;
    payload.projectName = downloads[0].project;
    const unlocked = new Set(unlockedFromCookie(req.cookies.get(ACCESS_COOKIE)?.value));
    for (const b of unlockedNow) unlocked.add(b.slug);
    cookies.push({ name: ACCESS_COOKIE, value: createToken({ projects: [...unlocked] }, ACCESS_TTL_S), path: "/api", maxAge: ACCESS_TTL_S });
  }

  if (submissionId) rememberSubmission(submissionId, payload);
  const res = NextResponse.json(payload);
  for (const c of cookies) {
    res.cookies.set(c.name, c.value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: c.path, maxAge: c.maxAge });
  }
  return res;
}
