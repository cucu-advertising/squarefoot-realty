"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { enquiryOptions } from "@/lib/projects";
import { validateEnquiry, type EnquiryKind, type FieldErrors } from "@/lib/validation";
import { sizeLabel, type AvailableBrochure } from "@/lib/brochureCatalog";
import { markEnquirySent } from "@/lib/enquiryPrompt";
import { REQUIREMENTS, REQUIREMENT_KEYS } from "@/lib/requirements";

/** One unlocked brochure, as returned by the server after a successful brochure request. */
export interface BrochureDownload {
  slug: string;
  title: string;
  project: string;
  pages: number;
  bytes: number;
  downloadName: string;
  url: string;
}

export interface EnquirySuccess {
  ok: true;
  id: string;
  downloads?: BrochureDownload[];
  downloadUrl?: string;
  projectName?: string;
}

interface Props {
  kind: EnquiryKind;
  project?: string;
  lockProject?: boolean;
  showMessage?: boolean;
  showVisitTime?: boolean;
  source: string;
  submitLabel: string;
  dark?: boolean;
  /** Brochure form: the brochures to choose from (shown as tick boxes instead of the project list). */
  brochureChoices?: AvailableBrochure[];
  /** Brochures ticked to begin with. */
  initialBrochures?: string[];
  onSuccess: (r: EnquirySuccess) => void;
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function EnquiryForm({
  kind,
  project = "",
  lockProject,
  showMessage,
  showVisitTime,
  source,
  submitLabel,
  dark,
  brochureChoices,
  initialBrochures,
  onSuccess,
}: Props) {
  const uid = useId();
  const [values, setValues] = useState({
    name: "", email: "", phone: "", project, message: "", visitTime: "", consent: false, company: "",
    propertyType: "", purpose: "", budget: "", timeline: "", contactVia: "",
  });
  // Step 1: what the visitor is looking for. Step 2: their contact details, then send.
  // Step 3 appears only when the server asks to check the mobile number with an SMS code.
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [verify, setVerify] = useState<{ to: string; length: number; challenge?: string } | null>(null);
  const [code, setCode] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [clock, setClock] = useState(0);
  const [notice, setNotice] = useState("");
  const stepRef = useRef<HTMLParagraphElement>(null);
  // What to focus once the other step is on screen: its heading, or a field that needs an answer.
  const pendingFocus = useRef<string | null>(null);
  const [brochures, setBrochures] = useState<string[]>(initialBrochures ?? []);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [serverError, setServerError] = useState("");
  const startedAt = useRef(Date.now());
  const submissionId = useRef(newId());
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => setValues((v) => ({ ...v, project })), [project]);
  const initialKey = (initialBrochures ?? []).join(",");
  useEffect(() => {
    if (initialKey) setBrochures(initialKey.split(","));
  }, [initialKey]);

  const toggleBrochure = (slug: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const on = e.target.checked;
    setBrochures((list) => {
      const next = on ? [...list, slug] : list.filter((b) => b !== slug);
      // Keep the catalogue order, so the downloads are listed the way the choices were.
      return (brochureChoices ?? []).map((b) => b.slug).filter((b) => next.includes(b));
    });
    if (errors.brochures) setErrors((er) => ({ ...er, brochures: undefined }));
  };
  const askBrochures = kind === "brochure" && brochureChoices !== undefined;
  const askProject = !lockProject && !askBrochures;
  // The fields on step 1; an error in any of them sends the visitor back there.
  const stepOneKeys: (keyof FieldErrors)[] = [...(askBrochures ? ["brochures" as const] : []), ...(askProject ? ["project" as const] : []), ...REQUIREMENT_KEYS];
  const onStepOne = (errs: FieldErrors) => stepOneKeys.filter((k) => errs[k]);

  useEffect(() => {
    const k = pendingFocus.current;
    if (!k) return;
    pendingFocus.current = null;
    if (k === "step") stepRef.current?.focus();
    else formRef.current?.querySelector<HTMLElement>(`[name="${k}"]`)?.focus();
  }, [step]);
  const goTo = (n: 1 | 2 | 3, focus = "step") => {
    pendingFocus.current = focus;
    setStep(n);
  };
  useEffect(() => {
    if (step !== 3) return;
    setClock(Date.now());
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);
  const resendWait = Math.max(0, Math.ceil((resendAt - clock) / 1000));
  const focusField = (k: string) =>
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[name="${k}"]`)?.focus());
  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value;
    setValues((v) => ({ ...v, [k]: value }));
    if (errors[k as keyof FieldErrors]) setErrors((er) => ({ ...er, [k]: undefined }));
    if (k === "phone") setVerify(null);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    const payload = askBrochures ? { ...values, brochures, project: brochures[0] ?? "" } : values;
    const check = validateEnquiry({ ...payload, kind });
    if (step === 1) {
      // "Next": every question on this step must be answered first.
      const missing = check.ok ? [] : onStepOne(check.errors);
      if (missing.length) {
        setErrors(Object.fromEntries(missing.map((k) => [k, (check as { errors: FieldErrors }).errors[k]])));
        focusField(missing[0]);
        return;
      }
      setErrors({});
      goTo(2);
      return;
    }
    if (!check.ok) {
      const back = onStepOne(check.errors);
      setErrors(check.errors);
      if (back.length) goTo(1, back[0]);
      else if (step === 3) goTo(2, Object.keys(check.errors)[0]);
      else focusField(Object.keys(check.errors)[0]);
      return;
    }
    if (step === 3 && verify) {
      if (code.length !== verify.length) {
        setErrors({ otp: `Please enter the ${verify.length}-digit code.` });
        focusField("otp");
        return;
      }
      return send(payload, { otp: code, otpChallenge: verify.challenge });
    }
    return send(payload, {});
  }

  /** Ask for a fresh SMS code (after the wait shown on the button). */
  function resend() {
    if (status === "sending" || resendWait > 0) return;
    const payload = askBrochures ? { ...values, brochures, project: brochures[0] ?? "" } : values;
    return send(payload, { otpResend: true });
  }

  async function send(payload: typeof values & { brochures?: string[] }, extra: Record<string, unknown>) {
    setStatus("sending");
    setServerError("");
    setNotice("");
    try {
      const res = await fetch(process.env.NEXT_PUBLIC_ENQUIRY_ENDPOINT || "/api/enquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...payload,
          kind,
          source,
          page: window.location.pathname,
          startedAt: startedAt.current,
          submissionId: submissionId.current,
          ...extra,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.otp && typeof data.otp.to === "string") {
        // The server has sent an SMS code to the visitor's mobile: ask for it.
        const fresh = data.otp.challenge !== verify?.challenge || step !== 3;
        setVerify({ to: data.otp.to, length: Number(data.otp.length) || 6, challenge: data.otp.challenge });
        setResendAt(Date.now() + (Number(data.otp.resendIn) || 0) * 1000);
        setClock(Date.now());
        setStatus("idle");
        setErrors({});
        if (fresh) setCode("");
        if (extra.otpResend) setNotice(`We have sent a new code to ${data.otp.to}.`);
        if (step !== 3) goTo(3, "otp");
        else focusField("otp");
        return;
      }
      if (!res.ok || !data.ok) {
        const fields: FieldErrors = data.fields ?? {};
        if (data.fields) {
          setErrors(fields);
          const back = onStepOne(fields);
          const details = Object.keys(fields).filter((k) => k !== "otp" && !back.includes(k as keyof FieldErrors));
          if (back.length) goTo(1, back[0]);
          else if (step === 3 && details.length) goTo(2, details[0]);
          else if (fields.otp) focusField("otp");
        }
        // A wrong code is shown under the code box; anything else above the buttons.
        const onlyCode = Object.keys(fields).length === 1 && fields.otp;
        setServerError(onlyCode ? "" : data.error ?? "Something went wrong. Please try again or call us directly.");
        setStatus("error");
        submissionId.current = newId();
        return;
      }
      setStatus("idle");
      // A later request from this form is a new submission, not a repeat of this one.
      submissionId.current = newId();
      // The visitor has been in touch: the enquiry pop-up no longer needs to ask.
      markEnquirySent();
      // If the form is shown again (e.g. "Get another brochure"), it starts from the choices,
      // with every answer and detail still filled in.
      pendingFocus.current = null;
      setStep(1);
      setVerify(null);
      setCode("");
      onSuccess(data as EnquirySuccess);
    } catch {
      setServerError("We couldn't reach the server. Please check your connection and try again.");
      setStatus("error");
      submissionId.current = newId();
    }
  }

  const err = (k: keyof FieldErrors) =>
    errors[k] ? (
      <span className="field__error" id={`${uid}-${k}-err`} role="alert">
        {errors[k]}
      </span>
    ) : null;
  const a11y = (k: keyof FieldErrors) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${uid}-${k}-err` : undefined,
  });

  const sending = status === "sending";
  const label = askBrochures && brochures.length > 1 ? submitLabel.replace(/brochure$/, "brochures") : submitLabel;

  return (
    <form ref={formRef} className={`form ${dark ? "on-dark" : ""}`} onSubmit={submit} noValidate aria-busy={sending} data-step={step}>
      <p ref={stepRef} className="form__step" tabIndex={-1} aria-live="polite">
        {step === 3 ? (
          <>
            <span>Last step</span> Verify your mobile
          </>
        ) : (
          <>
            <span>Step {step} of 2</span> {step === 1 ? "Your requirements" : "Your details"}
          </>
        )}
      </p>
      {step === 1 && (
        <>
          {askBrochures && (
            <fieldset className={`field bro-pick ${errors.brochures ? "has-error" : ""}`} aria-describedby={errors.brochures ? `${uid}-brochures-err` : undefined}>
              <legend>
                Brochures <span className="req" aria-hidden>*</span>
                <span className="bro-pick__hint"> Tick one or more</span>
              </legend>
              <div className="bro-pick__list">
                {brochureChoices!.map((b) => (
                  <label key={b.slug} className="bro-opt" htmlFor={`${uid}-bro-${b.slug}`}>
                    <input
                      id={`${uid}-bro-${b.slug}`}
                      name="brochures"
                      type="checkbox"
                      value={b.slug}
                      checked={brochures.includes(b.slug)}
                      onChange={toggleBrochure(b.slug)}
                      aria-invalid={errors.brochures ? true : undefined}
                    />
                    <span className="check__box" aria-hidden>
                      <svg viewBox="0 0 12 10">
                        <path d="M1 5l3.5 3.5L11 1" fill="none" stroke="currentColor" strokeWidth="1.8" />
                      </svg>
                    </span>
                    <span className="bro-opt__text">
                      <span className="bro-opt__t">{b.title}</span>
                      <span className="bro-opt__m">
                        PDF · {b.pages} pages · {sizeLabel(b.bytes)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              {err("brochures")}
            </fieldset>
          )}
          {askProject && (
            <Choices
              uid={uid}
              name="project"
              legend="Interested project"
              options={enquiryOptions.filter((o) => !o.hidden || o.value === values.project)}
              value={values.project}
              onChange={set("project")}
              error={err("project")}
            />
          )}
          {REQUIREMENTS.map((q) => (
            <Choices key={q.key} uid={uid} name={q.key} legend={q.label} options={q.options} value={values[q.key]} onChange={set(q.key)} error={err(q.key)} />
          ))}
          <div>
            <button type="submit" className={`pill pill--block ${dark ? "pill--light" : ""}`}>
              Next: your details <span className="arr" aria-hidden>→</span>
            </button>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className={`field ${errors.name ? "has-error" : ""}`}>
            <label htmlFor={`${uid}-name`}>
              Full name <span className="req" aria-hidden>*</span>
            </label>
            <input id={`${uid}-name`} name="name" autoComplete="name" placeholder="Your name" required value={values.name} onChange={set("name")} {...a11y("name")} />
            {err("name")}
          </div>
          <div className="form__row">
            <div className={`field ${errors.phone ? "has-error" : ""}`}>
              <label htmlFor={`${uid}-phone`}>
                Mobile number <span className="req" aria-hidden>*</span>
              </label>
              <input id={`${uid}-phone`} name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="We will call or WhatsApp you" required value={values.phone} onChange={set("phone")} {...a11y("phone")} />
              {err("phone")}
            </div>
            <div className={`field ${errors.email ? "has-error" : ""}`}>
              <label htmlFor={`${uid}-email`}>
                Email <span className="req" aria-hidden>*</span>
              </label>
              <input id={`${uid}-email`} name="email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" required value={values.email} onChange={set("email")} {...a11y("email")} />
              {err("email")}
            </div>
          </div>
          {showVisitTime && (
            <div className="field">
              <label htmlFor={`${uid}-visit`}>Preferred visit time</label>
              <input id={`${uid}-visit`} name="visitTime" placeholder="e.g. Saturday morning" value={values.visitTime} onChange={set("visitTime")} />
            </div>
          )}
          {showMessage && (
            <div className="field">
              <label htmlFor={`${uid}-message`}>Message</label>
              <textarea id={`${uid}-message`} name="message" placeholder="Tell us what you have in mind" value={values.message} onChange={set("message")} maxLength={1500} />
            </div>
          )}
          {/* Honeypot: hidden from people, tempting for bots. */}
          <div className="hp" aria-hidden="true">
            <label htmlFor={`${uid}-company`}>Company</label>
            <input id={`${uid}-company`} name="company" tabIndex={-1} autoComplete="off" value={values.company} onChange={set("company")} />
          </div>
          <div className={`field ${errors.consent ? "has-error" : ""}`}>
            <label className="check" htmlFor={`${uid}-consent`}>
              <input id={`${uid}-consent`} name="consent" type="checkbox" checked={values.consent} onChange={set("consent")} {...a11y("consent")} />
              <span className="check__box" aria-hidden>
                <svg viewBox="0 0 12 10">
                  <path d="M1 5l3.5 3.5L11 1" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              </span>
              <span>
                I agree to be contacted by Squarefoot Realty about my enquiry, and I have read the{" "}
                <Link href="/privacy" target="_blank">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            {err("consent")}
          </div>
          {status === "error" && serverError && (
            <p className="form__status" role="alert">
              {serverError}
            </p>
          )}
          <div className="form__nav">
            <button type="button" className="pill pill--ghost" onClick={() => goTo(1)} disabled={sending}>
              <span className="arr" aria-hidden>←</span> Back
            </button>
            <button type="submit" className={`pill pill--block ${dark ? "pill--light" : ""}`} disabled={sending}>
              {sending ? (
                <>
                  <span className="spinner" aria-hidden /> Sending…
                </>
              ) : (
                <>
                  {label} <span className="arr" aria-hidden>{kind === "brochure" ? "↓" : "↗"}</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
      {step === 3 && verify && (
        <>
          <p className="otp__lead">
            We have sent a {verify.length}-digit code by SMS to <strong>{verify.to}</strong>. Enter it here to{" "}
            {kind === "brochure" ? "get your brochure" : "send your enquiry"}.
          </p>
          <div className={`field ${errors.otp ? "has-error" : ""}`}>
            <label htmlFor={`${uid}-otp`}>
              SMS code <span className="req" aria-hidden>*</span>
            </label>
            <input
              id={`${uid}-otp`}
              name="otp"
              className="otp__input"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={verify.length}
              placeholder={"0".repeat(verify.length)}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, verify.length));
                if (errors.otp) setErrors((er) => ({ ...er, otp: undefined }));
              }}
              {...a11y("otp")}
            />
            {err("otp")}
          </div>
          <div className="otp__links">
            <button type="button" className="otp__link" onClick={resend} disabled={sending || resendWait > 0}>
              {resendWait > 0 ? `Send a new code in ${resendWait}s` : "Send a new code"}
            </button>
            <button type="button" className="otp__link" onClick={() => goTo(2, "phone")} disabled={sending}>
              Change number
            </button>
          </div>
          {notice && (
            <p className="otp__notice" role="status">
              {notice}
            </p>
          )}
          {status === "error" && serverError && (
            <p className="form__status" role="alert">
              {serverError}
            </p>
          )}
          <div className="form__nav">
            <button type="button" className="pill pill--ghost" onClick={() => goTo(2)} disabled={sending}>
              <span className="arr" aria-hidden>←</span> Back
            </button>
            <button type="submit" className={`pill pill--block ${dark ? "pill--light" : ""}`} disabled={sending}>
              {sending ? (
                <>
                  <span className="spinner" aria-hidden /> Checking…
                </>
              ) : (
                <>
                  Verify and {label.charAt(0).toLowerCase() + label.slice(1)} <span className="arr" aria-hidden>{kind === "brochure" ? "↓" : "↗"}</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

/** One question answered with a tap: a row of choices that work as radio buttons. */
function Choices({
  uid,
  name,
  legend,
  options,
  value,
  onChange,
  error,
}: {
  uid: string;
  name: string;
  legend: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error: React.ReactNode;
}) {
  return (
    <fieldset className={`choices ${error ? "has-error" : ""}`} aria-describedby={error ? `${uid}-${name}-err` : undefined}>
      <legend>
        {legend} <span className="req" aria-hidden>*</span>
      </legend>
      <div className="choices__list">
        {options.map((o) => (
          <label key={o.value} className="choice">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={onChange} aria-invalid={error ? true : undefined} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {error}
    </fieldset>
  );
}
