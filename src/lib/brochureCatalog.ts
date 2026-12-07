import catalog from "./brochure-catalog.json";

/**
 * The brochures a visitor can download after sending their details (one, two or all three).
 * The list itself is in brochure-catalog.json, which the Hostinger build also reads.
 * The PDFs live in /private/brochures/<slug>.pdf, which is never published and never committed
 * (see .gitignore). A brochure whose file is missing is simply not offered.
 */
export interface BrochureInfo {
  slug: string;
  /** Project name, as shown on the site. */
  project: string;
  /** What the visitor sees on the choice and the download button. */
  title: string;
  pages: number;
  /** File name the visitor's device saves. */
  downloadName: string;
}

export const BROCHURE_CATALOG: BrochureInfo[] = catalog;

export const brochureSlugs = new Set(BROCHURE_CATALOG.map((b) => b.slug));

/** A brochure that is on the server, with its size for the label (e.g. "6 MB"). */
export interface AvailableBrochure extends BrochureInfo {
  bytes: number;
}

export const sizeLabel = (bytes: number) => (bytes >= 1048576 ? `${Math.max(1, Math.round(bytes / 1048576))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
