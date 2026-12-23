/**
 * The questions asked before an enquiry is sent, so the sales team knows what the visitor is
 * looking for before the first call. Wording and choices as supplied by the client.
 * Keep in sync with $QUESTIONS in hostinger/lead.php.
 */
export const REQUIREMENTS = [
  {
    key: "propertyType",
    label: "Property preference",
    options: [
      { value: "ready", label: "Ready to move in" },
      { value: "under-construction", label: "Under construction" },
    ],
  },
  {
    key: "purpose",
    label: "Purpose of purchase",
    options: [
      { value: "self-use", label: "Self-use" },
      { value: "investment", label: "Investment" },
    ],
  },
  {
    key: "budget",
    label: "Budget",
    options: [
      { value: "3.5-4cr", label: "₹3.5 – 4 Cr" },
      { value: "4-5cr", label: "₹4 – 5 Cr" },
      { value: "above-5cr", label: "Above ₹5 Cr" },
    ],
  },
  {
    key: "timeline",
    label: "Purchase timeline",
    options: [
      { value: "immediate", label: "Immediate" },
      { value: "3-months", label: "Within 3 months" },
      { value: "6-months", label: "Within 6 months" },
      { value: "exploring", label: "Just exploring" },
    ],
  },
  {
    key: "contactVia",
    label: "Preferred interaction",
    options: [
      { value: "call", label: "Phone call" },
      { value: "whatsapp", label: "WhatsApp" },
    ],
  },
] as const;

export type RequirementKey = (typeof REQUIREMENTS)[number]["key"];
export const REQUIREMENT_KEYS = REQUIREMENTS.map((q) => q.key) as RequirementKey[];
export type Requirements = Record<RequirementKey, string>;

/** The visitor-facing wording of an answer, e.g. ("budget", "4-5cr") → "₹4 – 5 Cr". */
export function requirementLabel(key: RequirementKey, value: string | undefined) {
  const q = REQUIREMENTS.find((r) => r.key === key);
  return q?.options.find((o) => o.value === value)?.label ?? value ?? "";
}
