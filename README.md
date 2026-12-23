# Squarefoot Realty — website

Next.js 16 (App Router, TypeScript) · GSAP + ScrollTrigger + SplitText · Lenis · server-side enquiry handling and gated brochures.

## Run it

**Windows, quickest:** double-click `START-WEBSITE.bat`. It installs the first time, starts the site and opens http://localhost:3000. Keep its window open while you use the site. Needs Node.js 20 or newer (nodejs.org).

Or by hand:

```bash
npm install
cp .env.example .env.local      # then fill in values
npm run dev                     # http://localhost:3000
```

Production:

```bash
npm run build
BROCHURE_TOKEN_SECRET=$(openssl rand -hex 32) npm start
```

Tests (against a running server):

```bash
BASE=http://localhost:3000 node tests/e2e.mjs          # 119 functional, security and device checks
node tests/screens.mjs http://localhost:3000            # full-page screenshots → tests/screens
```

## Hosting on Hostinger (or any ordinary PHP hosting)

The site can also be built as plain files for a normal `public_html`, with no Node.js server:

```bash
npm run build:hostinger                         # uses https://sftrealty.in
SITE_URL=https://www.example.in npm run build:hostinger
```

This writes `hostinger-upload/`. Upload everything inside it (including `.htaccess` and the `sft-brochures/` folder) to `public_html`. In this version:

- the enquiry forms post to `lead.php` (same validation and spam protection as `/api/enquiry`): the visitor's answers to the requirement questions (`src/lib/requirements.ts`) and their details. Each enquiry is saved to `website-enquiries/leads.csv` **next to** `public_html`, outside the website, and emailed when the two email settings at the top of `enquiry.php` (`$SEND_TO`, `$SEND_FROM`) are filled in. `enquiry.php` only holds the settings (email, and MSG91 for the SMS code check), so website updates leave it out and the settings stay;
- images are resized once at build time (there is no image optimiser on plain hosting);
- brochures are handed out by `brochure.php`, the PHP twin of `/api/brochure` (see *Brochure downloads* below). The build copies each PDF from `private/brochures/` into `sft-brochures/` under an unguessable name; that folder is refused to web visitors twice (its own `.htaccess` and a rule in the site `.htaccess`). The signing key is made on first use and kept in `website-enquiries/`, outside `public_html`.

**Hosting.** This needs a Node.js host (Vercel, Render, or a VPS running `next start`), not static hosting, because the enquiry API and brochure gating run on the server. On serverless hosts the local leads file does not persist, so configure the webhook or SMTP destination.

## Where things live

| What | Where |
|---|---|
| Project facts, highlights, images, exploration views, plans, brochure keys | `src/lib/projects.ts` (single source of truth) |
| Company copy, nav, contact details (from env) | `src/lib/site.ts` |
| Design tokens (colour, type scale, spacing, radius, motion) | top of `src/app/globals.css` |
| Motion system (Lenis, reveals, pinned sequences) | `src/components/Motion.tsx` |
| Brochure list (names, pages, download file names) | `src/lib/brochure-catalog.json` (read by the site and the Hostinger build) |
| Gated PDFs (never public) | `private/brochures/<slug>.pdf`: `the-square.pdf`, `the-urban-ranch.pdf`, `squarefoot-origin.pdf`. **Not committed** (`.gitignore`), because the GitHub repository is public. Put them in place on the machine that builds or runs the site. A brochure whose PDF is missing is simply not offered |
| Web images | `public/images/<project>/` |
| Original Drive downloads (not deployed) | `source-assets/drive/` (The Square), `source-assets/origin/` (Squarefoot Origin) |
| Lead delivery (webhook / email / file) | `src/lib/leads.ts` |

## Design system (v3, benchmarked against stillform.homes)

- **Canvas:** warm sand `#EFE9DF` and ink `#1A1A18` (the logo wordmark colour). Brand red, brick and yellow are used for accents, progress and states only.
- **Type:** one scale (`--f-hero`, `--f-display`, `--f-h2`, `--f-h3`, `--f-statement`, `--f-lead`, `--f-body`, `--f-label`, `--f-link`). Large headlines are light (300) with tight tracking. Labels are 11px uppercase, spaced 0.2em. Montserrat stands in for Gotham.
- **Space:** `--sp-1`…`--sp-7`, `--section-y`, `--gutter`, `--gap`, one container (max 1680px) and one radius (`--radius`).
- **Components:** sticky hero with a fog edge on the section that slides over it; text links with an underline and arrow; pill buttons; nav labels that roll over on hover; rounded image cards.

## Motion inventory

| Where | What it does |
|---|---|
| First visit | Preloader: brand, a 00→100 counter tied to real image loading, then a wipe up (once per session) |
| Hero | Image unmasks from an inset rounded frame and settles from 1.25× scale; headline rises line by line; links, meta and caption follow. While the next section slides over, the image slowly scales |
| Headlines | Masked line-by-line reveal (SplitText), staggered |
| Statements | Words brighten in sync with scroll (reversible) |
| Images | Wipe-up reveal with scale settle; parallax on selected media |
| Philosophy collage | Scattered images converge, grow to near full screen, then change sideways (wipe left, next pushes in from the right). Caption, counter, "Scroll →" hint and prev/next buttons |
| Our projects (home) | The Square, The Urban Ranch and Squarefoot Origin side by side: scrolling down moves the row sideways, with arrows, a "Scroll →" hint and a progress line (swipe row on touch) |
| Project exploration | Pinned exploration of real renders on each project page: directional wipes, push-in, dot rail, big number and progress bar |
| Delivered reel | Horizontal reel driven by vertical scroll, on sand: paper cards (same family as the About steps) with a red-dot number, the name in the display face and facts on a hairline; cards with a project page lift on hover |
| Closing | Frame grows from a card to full screen, then the invitation appears |
| Project features | Paired cards slide in from the right over each other (where every feature has its own render) |
| Gallery | Focus image with Ken Burns, next-image preview, counter, swipe, keyboard and lightbox |
| Header | Hides on scroll down and returns on scroll up; colour follows whatever is under it |
| Step control | One control everywhere a sequence moves: ‹ 01 02 03 ›. Numbers jump, arrows step (exploration, features, opening images, projects row, delivered row) |
| Autoplay | After 6 s without scroll, click, touch, key or mouse movement, the sequence on screen moves to its next step; a yellow ring fills around the next arrow while it counts down. Pinned sequences stop at their last step; carousels loop. Off for reduced motion, open menus/viewers and background tabs |
| Project hover | Frosted "View project" label with a yellow dot follows the pointer; cards lift, outline in yellow and zoom their image |

Pinned sequences run only for fine pointers at 1024px and wider (`html.pin`). Phones, tablets and iPads keep native scrolling, and each sequence falls back to a deliberate static layout (swipe rows, stacked cards, tap-to-switch exploration). Reduced-motion visitors get the static layouts with no reveals.

## Brochure downloads

Three brochures are offered: **The Square**, **The Urban Ranch** and **Squarefoot Origin**. "Download brochure" on those project pages (hero and closing), in the footer and on the contact page leads to `/brochures`, with that project's brochure already ticked.

### How it works

1. On `/brochures` the visitor ticks one, two or all three brochures (each shows its name, page count and size) and gives name, mobile, email and consent.
2. The form is validated in the browser **and** on the server (`/api/enquiry`, or `lead.php` on Hostinger). Spam protection is a honeypot, a minimum fill time, a per-IP rate limit and a same-origin check. Duplicate submissions are idempotent. When the SMS check is on, the mobile number is confirmed with a code first (see below).
3. The lead (with the brochures asked for) is delivered to every configured destination. Download links are returned **only if at least one destination confirms**; otherwise the visitor gets a real error and no links.
4. The server returns one signed, 15-minute link per brochure and sets an httpOnly 12-hour cookie for those brochures only, so an expired link still works in the same browser.
5. `/api/brochure/[slug]` (or `brochure.php?b=<slug>`) sends the PDF as an attachment with a clear file name (e.g. `The-Square-Brochure-Squarefoot-Realty.pdf`) only with a valid link or cookie for **that** brochure. Without one, a browser is taken back to the form. No page contains a PDF address.

## Mobile number check (SMS code)

Before an enquiry or brochure request goes through, the visitor's mobile number can be checked with a one-time 6-digit code sent by SMS through [MSG91](https://msg91.com). It is **off** until MSG91 is set up:

- Node: `MSG91_AUTHKEY` and `MSG91_OTP_TEMPLATE` (the ID of an OTP template from MSG91's OTP section; its text must contain `##OTP##`, and in India it must be linked to a DLT-approved template).
- Hostinger: the `$MSG91_AUTHKEY` and `$MSG91_OTP_TEMPLATE` lines in `enquiry.php`.

How it works (`src/lib/otp.ts`, `src/lib/sms.ts`; `hostinger/lead.php` does the same):

1. The visitor answers the questions, gives their details and presses send. The server validates everything, makes a 6-digit code and asks MSG91 to send it (`POST https://control.msg91.com/api/v5/otp` with the authkey header, `template_id`, `mobile` and our own `otp`, per MSG91's SendOTP specification). Nothing is saved yet.
2. The form shows a last step, "Verify your mobile". The right code (10 minutes, 5 tries, works once) lets the enquiry through. Only then is it saved and emailed, and only then are brochure links given. The code is checked on our server; it is never sent to the browser, and only a keyed hash of it is stored.
3. A checked number needs no new code in the same browser for 12 hours (httpOnly cookie).
4. Limits: a new code after 30 seconds; 5 codes per number per day; 10 per visitor per hour; 300 in all per day (protects the SMS balance).
5. Codes go to Indian mobile numbers (+91) only. International numbers are accepted without a code. If MSG91 cannot send a code (wrong key or template, no balance, no answer) or the day's limit is reached, the enquiry is still accepted so no lead is lost. Each lead records the outcome (`mobileCheck` in Node; the "mobile verified" column in `leads.csv`; a "Mobile verified" line in the email), including MSG91's reason when sending failed.

Tested against a local stand-in for MSG91 that answers as its specification shows (`tests/otp.mjs`), not against a real MSG91 account, because none was supplied. Send one real enquiry after setting it up.

## Lead destinations (set at least one in production)

- `LEADS_WEBHOOK_URL` (+ optional `LEADS_WEBHOOK_TOKEN`): a JSON POST to a CRM, Zapier, Make or Google Apps Script.
- SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `LEADS_EMAIL_TO`, `LEADS_EMAIL_FROM`): one email per lead, with reply-to set to the visitor.
- `LEADS_FILE_STORE=on` (default): appends to `data/leads.jsonl`. Works on a VPS.

All three were verified locally against a test webhook receiver and a local SMTP sink, and so was the all-destinations-down failure path. They have **not** been tested against the client's real CRM or mailbox, because none was supplied.

## Content and asset inventory

| Item | Source | Status |
|---|---|---|
| Brand (logo vector, colours, Gotham, "Everything and Beyond") | Branding PDF | Used |
| Company copy | Website copy .docx | Used, condensed |
| The Square: facts, RERA P02400005775, highlights, amenities, plans, distances | The Square brochure | Used. Brochure offered after the form (web copy of the 249 MB Drive file: 27 pages, 28 MB) |
| The Square renders | **Google Drive folder: all 13 files** (12 renders at 4000px + master-plan PDF) | Used. Originals in `source-assets/drive/`, web exports in `public/images/the-square/` |
| Squarefoot Origin: 27 villas, 2.8 acres, G+2, 10,500 sft clubhouse | Website copy (clubhouse area updated by the client from 8,500 to 10,500 sft) | Used |
| Squarefoot Origin renders and plans | **Google Drive folder: all 15 files** (site aerial, entrance, clubhouse, 9 villa renders, East facing ground/first/second floor plans) | Used: hero, highlights, 5-view exploration, gallery, amenities, floor plans, closing, plus the cards on the home and projects pages and the menus. Originals in `source-assets/origin/`, web exports in `public/images/squarefoot-origin/`. The white margins on the entrance and clubhouse sheets were trimmed; nothing else was altered. Room names on the plan tabs are read directly off the plans |
| The Urban Ranch: 163 villas, 19.5 acres, RCC Mivan G+2, 292/301/351 sq. yd plots, 3,807–4,927 sft, 11.5 ft ceilings, ~30,000 sft clubhouse, amenities, plans (Types 1–3, East & West), distances, TG RERA P02400009631 | Urban Ranch brochure PDF (from the earlier GitHub history) | Used |
| The Urban Ranch renders | Google Drive folder "Lifaang Renders" (7 JPGs; PSDs not used) | Used. Identified as Urban Ranch because the aerial is the same render as brochure p.3. Web exports in `public/images/the-urban-ranch/`, originals in `source-assets/lifaang/` |
| Trans Elite, Challa Elite | Brochures (Challa Elite PDF; Trans Elite spreads supplied as images) | Used for facts. Not offered for download |
| Trans Arcade, Lokeshwari Residency | Copy | Listed as delivered; no detail pages |

## Needs client confirmation

0. **"Lifaang Renders" are used as The Urban Ranch** (the aerial matches the Urban Ranch brochure). The Urban Ranch is still labelled *Upcoming*, although its brochure carries TG RERA P02400009631.

1. **Signature highlights** (automation, aluminium windows, 25,000 sft+ clubhouse) are from **The Square** brochure, not Urban Ranch; nothing has been supplied for Urban Ranch.
2. The brochure says "**provision** for home automation (optional)", so the site says "Automation-ready homes".
3. **Commercial render**: the render signed "Trans Elite" is attributed to **Trans Arcade**. Please confirm.
4. The "Aluminium windows" image is a **crop of the real east-facing villa render**, not a separate render.
5. Footer disclaimer and Privacy Policy need legal review.

## Missing

- **Verified contact details** (office address, phone, email, WhatsApp, hours). The blocks stay hidden until these are set in env vars.
- **Real lead destination** (CRM webhook or SMTP credentials).
- Squarefoot Origin West facing floor plans and RERA number.
- Information for the delivered-projects cards on the home page (currently: type, location and facts from the brochures).
- Exact site map pins (maps currently search by locality).
- Gotham webfont licence.
