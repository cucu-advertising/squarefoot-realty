"use client";

/**
 * Image loader for the Hostinger (plain files) build only. scripts/build-hostinger.mjs saves each
 * photo in these widths, and the browser picks the one that suits the screen: small files for
 * phones, the full-size picture for iPads and large screens.
 */
export const staticImageWidths = [828, 1600, 2560, 3840];

export default function staticImageLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const m = /^\/images\/(.+)\.jpe?g$/i.exec(src);
  if (!m) return src;
  const w = staticImageWidths.find((x) => x >= width) ?? staticImageWidths[staticImageWidths.length - 1];
  return `/images/_w${w}/${m[1]}.webp`;
}
