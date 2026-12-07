import "server-only";
import fs from "node:fs";
import path from "node:path";
import { BROCHURE_CATALOG, type AvailableBrochure } from "./brochureCatalog";

/** Brochure PDFs: /private/brochures/<slug>.pdf (never served statically, never committed). */
export const BROCHURE_DIR = path.join(process.cwd(), "private", "brochures");

const fileFor = (slug: string) => path.join(BROCHURE_DIR, `${slug}.pdf`);

/** The brochure for this slug, if it is in the catalogue and its file is present. */
export function getBrochure(slug: string) {
  const entry = BROCHURE_CATALOG.find((b) => b.slug === slug);
  if (!entry) return undefined;
  const file = fileFor(slug);
  let bytes = 0;
  try {
    bytes = fs.statSync(file).size;
  } catch {
    return undefined;
  }
  return { ...entry, bytes, path: file };
}

/** Every brochure that can be offered right now, in catalogue order. */
export function availableBrochures(): AvailableBrochure[] {
  return BROCHURE_CATALOG.flatMap((b) => {
    const found = getBrochure(b.slug);
    return found ? [{ ...b, bytes: found.bytes }] : [];
  });
}
