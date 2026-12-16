/**
 * When to show the enquiry pop-up. Stored in the visitor's own browser only:
 *  - closed with × (or "just browsing"): not again for a day;
 *  - an enquiry sent from any form on the site: not again (for six months).
 * If storage is blocked (some private windows), it is remembered for the current visit only.
 */
const KEY = "sf-enquiry-popup";
const DAY = 24 * 60 * 60 * 1000;
const CLOSED_FOR = DAY;
const SENT_FOR = 180 * DAY;

type State = { closed?: number; sent?: number };
let memory: State = {};

function read(): State {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === "object" ? { ...memory, ...v } : memory;
  } catch {
    return memory;
  }
}

function write(v: State) {
  memory = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

export function popupDue(now = Date.now()): boolean {
  const s = read();
  if (typeof s.sent === "number" && now - s.sent < SENT_FOR) return false;
  if (typeof s.closed === "number" && now - s.closed < CLOSED_FOR) return false;
  return true;
}

export const markPopupClosed = () => write({ ...read(), closed: Date.now() });
export const markEnquirySent = () => write({ ...read(), sent: Date.now() });
