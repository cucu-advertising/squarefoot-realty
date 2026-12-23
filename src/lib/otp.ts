import "server-only";
import crypto from "node:crypto";
import { createToken, verifyToken, hmac, safeEqual } from "./tokens";
import { sendSmsCode, smsProvider } from "./sms";

/**
 * Mobile number check by SMS code (OTP), before an enquiry is accepted. Mirrors hostinger/lead.php.
 *
 * Off until an SMS provider is set (SMS_PROVIDER, SMS_API_KEY, SMS_TEMPLATE; see sms.ts).
 * The code is made here and only delivered by the provider, so checking it needs no provider call.
 * Codes go to Indian mobile numbers (+91) only; other numbers are accepted unchecked, and the lead
 * says so. If the provider cannot send a code, the enquiry is still accepted and marked unchecked,
 * so a provider problem never loses a lead.
 *
 * Node version: the code travels in a signed "challenge" the browser sends back, so it also works
 * on serverless hosts. The send limits below are kept in memory (per server instance).
 */
export const OTP_LENGTH = 6;
export const OTP_TTL_S = 10 * 60;
export const OTP_RESEND_S = 30;
const OTP_MAX_TRIES = 5;
const PHONE_MAX_PER_DAY = 5;
const IP_MAX_PER_HOUR = 10;
export const DAILY_SMS_LIMIT = 300;
export const VERIFIED_COOKIE = "sf_mobile_verified";
export const VERIFIED_TTL_S = 12 * 60 * 60;

/** How the visitor's mobile number was checked. */
export type MobileCheck = "verified" | "off" | "international" | "send-failed" | "daily-limit";

export function mobileCheckLabel(check: MobileCheck, detail?: string) {
  switch (check) {
    case "verified":
      return "Yes, by SMS code";
    case "off":
      return "Not checked (the SMS check is switched off)";
    case "international":
      return "Not checked (SMS codes go to Indian mobile numbers only)";
    case "send-failed":
      return `Not checked (the SMS code could not be sent${detail ? `: ${detail}` : ""})`;
    case "daily-limit":
      return `Not checked (today's limit of ${DAILY_SMS_LIMIT} SMS codes was reached)`;
  }
}

/** "+919876543210" → "+91 98765 43210", as shown on the code screen. */
export const prettyPhone = (p: string) => (/^\+91\d{10}$/.test(p) ? `+91 ${p.slice(3, 8)} ${p.slice(8)}` : p);

const sends = new Map<string, number[]>();
const tries = new Map<string, number>();
const lastSent = new Map<string, { at: number; challenge: string }>();
let day = { date: "", count: 0 };

function recent(key: string, windowMs: number) {
  const now = Date.now();
  const list = (sends.get(key) ?? []).filter((t) => now - t < windowMs);
  sends.set(key, list);
  if (sends.size > 5000) for (const [k, v] of sends) if (!v.length) sends.delete(k);
  return list;
}

type Reply = { done: false; status: number; payload: Record<string, unknown> };
type Outcome = { done: true; check: MobileCheck; detail?: string; cookie?: string };

const refuse = (status: number, error: string, field?: string): Reply => ({
  done: false,
  status,
  payload: { ok: false, error, ...(field ? { fields: { otp: field } } : {}) },
});

/**
 * Decide whether this enquiry may go ahead. Either the enquiry continues (done: true, with how the
 * number was checked), or the visitor is asked for a code / told the code is wrong (done: false).
 */
export async function checkMobile(input: {
  phone: string;
  body: Record<string, unknown>;
  ip: string;
  cookie?: string;
}): Promise<Reply | Outcome> {
  const { phone, body, ip } = input;
  if (!smsProvider()) return { done: true, check: "off" };
  if (!/^\+91[6-9]\d{9}$/.test(phone)) return { done: true, check: "international" };
  // Checked in this browser in the last few hours: no new code needed.
  if (verifyToken<{ ph: string }>(input.cookie)?.ph === phone) return { done: true, check: "verified" };

  const code = typeof body.otp === "string" ? body.otp.replace(/\D/g, "") : "";
  if (code) {
    const ch = verifyToken<{ ph: string; h: string; n: string }>(typeof body.otpChallenge === "string" ? body.otpChallenge : "");
    if (!ch || ch.ph !== phone) {
      return refuse(422, "This code has expired. Please ask for a new one.", "This code has expired. Please ask for a new one.");
    }
    const used = (tries.get(ch.n) ?? 0) + 1;
    tries.set(ch.n, used);
    if (tries.size > 5000) tries.clear();
    if (used > OTP_MAX_TRIES) {
      return refuse(422, "Too many tries. Please ask for a new code.", "Too many tries. Please ask for a new code.");
    }
    if (code.length !== OTP_LENGTH || !safeEqual(ch.h, hmac(`otp|${phone}|${code}|${ch.n}`))) {
      const left = OTP_MAX_TRIES - used;
      const msg = left > 0 ? `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code is not right. Please ask for a new code.";
      return refuse(422, msg, msg);
    }
    tries.set(ch.n, OTP_MAX_TRIES + 1); // a code works once
    lastSent.delete(phone);
    return { done: true, check: "verified", cookie: createToken({ ph: phone }, VERIFIED_TTL_S) };
  }

  // No code yet: send one. A repeat of the same request shortly after gets the code already sent.
  const now = Date.now();
  const last = lastSent.get(phone);
  const since = last ? Math.floor((now - last.at) / 1000) : Infinity;
  if (last && body.otpResend !== true && since < OTP_TTL_S - 60) {
    return { done: false, status: 200, payload: codeSent(phone, last.challenge, Math.max(0, OTP_RESEND_S - since)) };
  }
  if (since < OTP_RESEND_S) {
    const wait = OTP_RESEND_S - since;
    return refuse(429, `Please wait ${wait} seconds before asking for another code.`);
  }
  if (recent(`p:${phone}`, 24 * 3600_000).length >= PHONE_MAX_PER_DAY || recent(`ip:${ip}`, 3600_000).length >= IP_MAX_PER_HOUR) {
    return refuse(429, "We have already sent several codes. Please try again later, or call us.");
  }
  const today = new Date().toISOString().slice(0, 10);
  if (day.date !== today) day = { date: today, count: 0 };
  if (day.count >= DAILY_SMS_LIMIT) return { done: true, check: "daily-limit" };

  const otp = crypto.randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, "0");
  day.count++;
  sends.get(`p:${phone}`)!.push(now);
  sends.get(`ip:${ip}`)!.push(now);
  const sent = await sendSmsCode(phone, otp);
  if (!sent.ok) {
    console.error(`[otp] SMS code to ${phone} not sent: ${sent.error}`);
    return { done: true, check: "send-failed", detail: sent.error };
  }
  const n = crypto.randomBytes(9).toString("base64url");
  const challenge = createToken({ ph: phone, h: hmac(`otp|${phone}|${otp}|${n}`), n }, OTP_TTL_S);
  lastSent.set(phone, { at: now, challenge });
  if (lastSent.size > 5000) for (const [k, v] of lastSent) if (now - v.at > OTP_TTL_S * 1000) lastSent.delete(k);
  return { done: false, status: 200, payload: codeSent(phone, challenge, OTP_RESEND_S) };
}

const codeSent = (phone: string, challenge: string, resendIn: number) => ({
  ok: false,
  otp: { to: prettyPhone(phone), length: OTP_LENGTH, resendIn, challenge },
});
