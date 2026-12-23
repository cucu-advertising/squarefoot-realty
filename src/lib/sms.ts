import "server-only";

/**
 * Sends the SMS code (OTP) through MSG91 (msg91.com). Mirrors sft_sms_send() in hostinger/lead.php.
 *
 *   MSG91_AUTHKEY       the MSG91 account's authkey
 *   MSG91_OTP_TEMPLATE  the ID of an OTP template in MSG91's OTP section (its text contains ##OTP##)
 *
 * Both empty: the SMS check is off. Written to MSG91's SendOTP specification
 * (docs.msg91.com/otp/sendotp.openapi.yml): POST https://control.msg91.com/api/v5/otp with the
 * authkey in an "authkey" header and template_id, mobile (country code + number, digits only) and
 * our own code in "otp" as query parameters. Success is {"type":"success"}; failures come back as
 * {"type":"error","message":...}, sometimes with HTTP 200.
 */
export function smsProvider(): { authkey: string; template: string } | null {
  const authkey = (process.env.MSG91_AUTHKEY ?? "").trim();
  const template = (process.env.MSG91_OTP_TEMPLATE ?? "").trim();
  return authkey && template ? { authkey, template } : null;
}

type Sent = { ok: true } | { ok: false; error: string };

export async function sendSmsCode(phone: string, code: string, expiryMinutes = 10): Promise<Sent> {
  const p = smsProvider();
  if (!p) return { ok: false, error: "MSG91 is not set up" };
  // Tests only: a local stand-in for MSG91.
  const base = (process.env.SMS_API_BASE || "https://control.msg91.com").replace(/\/$/, "");
  const query = new URLSearchParams({
    template_id: p.template,
    mobile: phone.replace(/\D/g, ""),
    otp: code,
    otp_length: String(code.length),
    otp_expiry: String(expiryMinutes),
  });
  try {
    const res = await fetch(`${base}/api/v5/otp?${query}`, {
      method: "POST",
      headers: { authkey: p.authkey, "content-type": "application/json", accept: "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => null)) as { type?: string; message?: unknown } | null;
    if (data?.type === "success") return { ok: true };
    const why = typeof data?.message === "string" && data.message ? data.message : `HTTP ${res.status}`;
    return { ok: false, error: `MSG91: ${why.slice(0, 120)}` };
  } catch (e) {
    return { ok: false, error: (e as Error).name === "TimeoutError" ? "MSG91 did not answer in time" : "could not reach MSG91" };
  }
}
