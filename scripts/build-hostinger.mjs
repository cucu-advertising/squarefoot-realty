/**
 * Build the site as plain files for ordinary web hosting (Hostinger public_html).
 *
 *   npm run build:hostinger            → hostinger-upload/  (upload its contents to public_html)
 *   SITE_URL=https://example.in npm run build:hostinger
 *
 * The Node-only parts are left out: API routes (the contact form posts to enquiry.php instead),
 * image optimisation (images are resized here once) and the gated-brochure download.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const SITE_URL = (process.env.SITE_URL || "https://sftrealty.in").replace(/\/$/, "");
const api = path.join(root, "src/app/api");
const apiHeld = path.join(root, "src/app/_api-held-for-static-build");
// With output: "export", this Next.js version writes the finished site into distDir (.next-static).
const outDir = path.join(root, ".next-static");
const dest = path.join(root, "hostinger-upload");

if (existsSync(apiHeld)) renameSync(apiHeld, api); // recover from an interrupted earlier run
rmSync(path.join(root, ".next-static"), { recursive: true, force: true });

// API routes cannot exist in a static export: park them for the duration of the build.
renameSync(api, apiHeld);
let result;
try {
  result = spawnSync(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "build"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, STATIC_EXPORT: "1", NEXT_PUBLIC_SITE_URL: SITE_URL, NEXT_PUBLIC_ENQUIRY_ENDPOINT: "/enquiry.php" },
  });
} finally {
  renameSync(apiHeld, api);
}
if (result.status !== 0) process.exit(result.status ?? 1);

// Collect the export (older Next.js versions write it to out/).
const exported = existsSync(path.join(outDir, "index.html")) ? outDir : path.join(root, "out");
if (!existsSync(path.join(exported, "index.html"))) throw new Error("Static export not found in .next-static/ or out/");
rmSync(dest, { recursive: true, force: true });
cpSync(exported, dest, { recursive: true });
rmSync(exported, { recursive: true, force: true });

// Resize images once (the server-side optimiser is not available on plain hosting).
const sharp = (await import("sharp")).default;
let before = 0, after = 0, count = 0;
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)]));
for (const file of walk(path.join(dest, "images")).filter((f) => /\.jpe?g$/i.test(f))) {
  const input = await sharp(file).toBuffer();
  const meta = await sharp(input).metadata();
  const isPlan = /\/plan-/.test(file);
  const out = await sharp(input)
    .resize({ width: Math.min(meta.width ?? 2400, isPlan ? 2600 : 2400), withoutEnlargement: true })
    .jpeg({ quality: isPlan ? 84 : 78, progressive: true, mozjpeg: true })
    .toBuffer();
  before += input.length;
  if (out.length < input.length) {
    writeFileSync(file, out);
    after += out.length;
  } else after += input.length;
  count++;
}

cpSync(path.join(root, "hostinger/enquiry.php"), path.join(dest, "enquiry.php"));
cpSync(path.join(root, "hostinger/.htaccess"), path.join(dest, ".htaccess"));

const mb = (n) => (n / 1048576).toFixed(1) + " MB";
console.log(`\nHostinger build ready: ${path.relative(root, dest)}/  (site URL ${SITE_URL})`);
console.log(`Images: ${count} resized, ${mb(before)} → ${mb(after)}`);
console.log("Upload everything inside hostinger-upload/ (including .htaccess) to public_html, then set the two lines at the top of enquiry.php.");
