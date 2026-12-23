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
  const [step, setStep] = useState<1 | 2>(1);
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
  const goTo = (n: 1 | 2, focus = "step") => {
    pendingFocus.current = focus;
    setStep(n);
  };
  const focusField = (k: string) =>
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[name="${k}"]`)?.focus());
  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value;
    setValues((v) => ({ ...v, [k]: value }));
    if (errors[k as keyof FieldErrors]) setErrors((er) => ({ ...er, [k]: undefined }));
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
      else focusField(Object.keys(check.errors)[0]);
      return;
    }
    setStatus("sending");
    setServerError("");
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
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (data.fields) {
          setErrors(data.fields);
          const back = onStepOne(data.fields);
          if (back.length) goTo(1, back[0]);
        }
        setServerError(data.error ?? "Something went wrong. Please try again or call us directly.");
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
        <span>Step {step} of 2</span> {step === 1 ? "Your requirements" : "Your details"}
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
