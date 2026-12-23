<?php
/**
 * Squarefoot Realty: website enquiry handler for ordinary (PHP) hosting such as Hostinger.
 * The enquiry forms post JSON here: the visitor's answers to the requirement questions
 * (src/lib/requirements.ts) and their contact details. Same rules as the Node version
 * (src/app/api/enquiry): same-origin check, honeypot, minimum fill time, rate limit, validation,
 * duplicate protection.
 *
 * Every enquiry is saved to a private CSV OUTSIDE the website folder and, when the two email
 * settings in enquiry.php are filled in, emailed to you. The visitor only sees "thank you" when
 * at least one of the two worked.
 *
 * Brochure requests (from /brochures/) also get one signed download link per brochure, made by
 * sft-brochures/lib.php, but only after the enquiry has been saved or emailed.
 */

// ---- Settings: the two email lines at the top of enquiry.php ----
// They stay in enquiry.php so that uploading a new version of the website never resets them.
// Read as text: enquiry.php is not run from here.
function sft_setting($name) {
    $file = __DIR__ . '/enquiry.php';
    $src = is_file($file) ? (string) @file_get_contents($file, false, null, 0, 20000) : '';
    if (preg_match('/^[ \t]*\$' . $name . '[ \t]*=[ \t]*([\'"])([^\'"\r\n]*)\1[ \t]*;/m', $src, $m)) return trim($m[2]);
    return '';
}
$SEND_TO = sft_setting('SEND_TO');
$SEND_FROM = sft_setting('SEND_FROM');

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function reply($status, $payload) {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    reply(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

// Same-origin check: browsers always send Origin on POST fetches.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = strtolower($_SERVER['HTTP_HOST'] ?? '');
if ($origin !== '') {
    $o = parse_url($origin);
    $originHost = strtolower(($o['host'] ?? '') . (isset($o['port']) ? ':' . $o['port'] : ''));
    if ($originHost !== $host) reply(403, ['ok' => false, 'error' => 'Invalid origin.']);
}

$raw = file_get_contents('php://input', false, null, 0, 20000);
$body = json_decode($raw ?: '', true);
if (!is_array($body)) reply(400, ['ok' => false, 'error' => 'Invalid request.']);

// ---- Private storage, outside public_html (falls back to a locked folder if not writable) ----
$store = dirname(__DIR__) . '/website-enquiries';
if (!is_dir($store)) @mkdir($store, 0750, true);
if (!is_dir($store) || !is_writable($store)) {
    $store = __DIR__ . '/.enquiries';
    if (!is_dir($store)) @mkdir($store, 0750, true);
    if (!file_exists($store . '/.htaccess')) @file_put_contents($store . '/.htaccess', "Require all denied\nDeny from all\n");
}

function read_json($file) {
    if (!is_file($file)) return [];
    $d = json_decode((string) @file_get_contents($file), true);
    return is_array($d) ? $d : [];
}
function write_json($file, $data) {
    @file_put_contents($file, json_encode($data), LOCK_EX);
}

// Duplicate submission (double click, retry): return the original outcome.
$submissionId = is_string($body['submissionId'] ?? null) ? substr($body['submissionId'], 0, 64) : '';
$seenFile = $store . '/seen.json';
$seen = read_json($seenFile);
if ($submissionId !== '' && isset($seen[$submissionId])) reply(200, $seen[$submissionId]);

// Spam protection: honeypot + minimum time to fill + rate limit.
if (is_string($body['company'] ?? null) && trim($body['company']) !== '') {
    reply(400, ['ok' => false, 'error' => 'Your enquiry could not be sent.']);
}
$startedAt = is_numeric($body['startedAt'] ?? null) ? (float) $body['startedAt'] : 0;
if ($startedAt <= 0 || (microtime(true) * 1000 - $startedAt) < 2500) {
    reply(400, ['ok' => false, 'error' => 'That was quick! Please check your details and try again.']);
}
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$hitsFile = $store . '/rate.json';
$hits = read_json($hitsFile);
$now = time();
foreach ($hits as $k => $list) {
    $hits[$k] = array_values(array_filter($list, function ($t) use ($now) { return $now - $t < 600; }));
    if (!$hits[$k]) unset($hits[$k]);
}
if (count($hits[$ip] ?? []) >= 6) {
    reply(429, ['ok' => false, 'error' => 'Too many requests. Please try again in a few minutes.']);
}
$hits[$ip][] = $now;
write_json($hitsFile, $hits);

// ---- Validation (mirrors src/lib/validation.ts) ----
function clean($v, $max) {
    if (!is_string($v)) return '';
    $v = preg_replace('/[\x00-\x1f\x7f]/u', ' ', $v);
    $v = trim(preg_replace('/\s+/u', ' ', $v));
    return mb_substr($v, 0, $max);
}
// Keep in sync with enquiryOptions in src/lib/projects.ts.
$PROJECTS = [
    'the-square' => 'The Square',
    'the-urban-ranch' => 'The Urban Ranch',
    'squarefoot-origin' => 'Squarefoot Origin',
    'trans-elite' => 'Trans Elite',
    'challa-elite' => 'Challa Elite',
    'layouts-plots' => 'Layouts and plots',
    'commercial' => 'Commercial',
    'other' => 'Other',
];

// Keep in sync with REQUIREMENTS in src/lib/requirements.ts.
$QUESTIONS = [
    'propertyType' => ['Property preference', ['ready' => 'Ready to move in', 'under-construction' => 'Under construction']],
    'purpose' => ['Purpose of purchase', ['self-use' => 'Self-use', 'investment' => 'Investment']],
    'budget' => ['Budget', ['3.5-4cr' => '₹3.5 – 4 Cr', '4-5cr' => '₹4 – 5 Cr', 'above-5cr' => 'Above ₹5 Cr']],
    'timeline' => ['Purchase timeline', ['immediate' => 'Immediate', '3-months' => 'Within 3 months', '6-months' => 'Within 6 months', 'exploring' => 'Just exploring']],
    'contactVia' => ['Preferred interaction', ['call' => 'Phone call', 'whatsapp' => 'WhatsApp']],
];

$kind = in_array($body['kind'] ?? '', ['brochure', 'contact', 'interest'], true) ? $body['kind'] : 'contact';
$name = clean($body['name'] ?? '', 80);
$email = strtolower(clean($body['email'] ?? '', 120));
$phoneRaw = clean($body['phone'] ?? '', 24);
$project = clean($body['project'] ?? '', 40);
$message = is_string($body['message'] ?? null) ? mb_substr(trim($body['message']), 0, 1500) : '';
$visitTime = clean($body['visitTime'] ?? '', 80);
$consent = ($body['consent'] ?? false) === true;
$source = clean($body['source'] ?? '', 120) ?: 'website';
$page = clean($body['page'] ?? '', 200);

function normalise_phone($raw) {
    $t = trim($raw);
    $d = preg_replace('/\D/', '', $t);
    if (preg_match('/^(?:91|0)?[6-9]\d{9}$/', $d) && $t[0] !== '+') return '+91' . substr($d, -10);
    if (strpos($t, '+91') === 0 && preg_match('/^91[6-9]\d{9}$/', $d)) return '+' . $d;
    if ($t !== '' && $t[0] === '+' && strpos($t, '+91') !== 0 && strlen($d) >= 8 && strlen($d) <= 15) return '+' . $d;
    return null;
}

$errors = [];
if (mb_strlen($name) < 2 || !preg_match("/^\\p{L}[\\p{L} .'-]*$/u", $name)) $errors['name'] = 'Please enter your full name.';
if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/', $email)) $errors['email'] = 'Please enter a valid email address.';
$phone = normalise_phone($phoneRaw);
if (!$phone) $errors['phone'] = 'Please enter a valid mobile number.';

// Brochure request: which brochures (mirrors validateEnquiry). Only names that look like a slug count.
$brochures = [];
if ($kind === 'brochure') {
    $asked = is_array($body['brochures'] ?? null) ? $body['brochures'] : [];
    foreach ($asked as $b) {
        if (is_string($b) && preg_match('/^[a-z0-9-]{1,40}$/', $b) && !in_array($b, $brochures, true) && count($brochures) < 10) $brochures[] = $b;
    }
    if (!$brochures && preg_match('/^[a-z0-9-]{1,40}$/', $project)) $brochures = [$project];
    if (!$brochures) $errors['brochures'] = 'Please choose at least one brochure.';
    elseif (!in_array($project, $brochures, true)) $project = $brochures[0];
}
if (!isset($PROJECTS[$project]) && !isset($errors['brochures'])) $errors['project'] = 'Please choose a project.';
// Every requirement question needs one of its own answers.
$answers = [];
foreach ($QUESTIONS as $key => $q) {
    $v = clean($body[$key] ?? '', 40);
    if (isset($q[1][$v])) $answers[$key] = $q[1][$v];
    else $errors[$key] = 'Please choose one.';
}
if (!$consent) $errors['consent'] = 'Please confirm we may contact you.';
if ($errors) reply(422, ['ok' => false, 'error' => 'Please check the highlighted fields.', 'fields' => $errors]);

// Every brochure asked for must be on the server (and links must be signable), or nothing is unlocked.
$brochureMap = [];
if ($kind === 'brochure') {
    $lib = __DIR__ . '/sft-brochures/lib.php';
    if (is_file($lib)) {
        require_once $lib;
        $brochureMap = sft_brochure_map();
    }
    $missing = array_diff($brochures, array_keys($brochureMap));
    if ($missing || !function_exists('sft_key') || sft_key() === '') {
        reply(404, ['ok' => false, 'error' => 'This brochure is not available right now. Please call us and we will send it to you.']);
    }
}
$brochureTitles = array_map(function ($b) use ($brochureMap) { return $brochureMap[$b]['title'] ?? $b; }, $brochures);

$id = bin2hex(random_bytes(8));
$when = gmdate('Y-m-d H:i:s') . ' UTC';
$projectLabel = $PROJECTS[$project];

// ---- 1. Save to the private CSV ----
function csv_cell($v) {
    $v = (string) $v;
    if ($v !== '' && strpbrk($v[0], '=+-@') !== false) $v = "'" . $v; // spreadsheet formula injection guard
    return $v;
}
$saved = false;
// leads.csv: enquiries with the requirement answers (earlier ones stay in enquiries.csv).
$csv = $store . '/leads.csv';
$new = !is_file($csv);
$fh = @fopen($csv, 'a');
if ($fh) {
    if (flock($fh, LOCK_EX)) {
        $questionTitles = array_map(function ($q) { return strtolower($q[0]); }, array_values($QUESTIONS));
        if ($new) fputcsv($fh, array_merge(['id', 'received', 'name', 'email', 'phone', 'project'], $questionTitles, ['type', 'visit time', 'message', 'page', 'source', 'consent']));
        $type = $brochures ? 'brochure: ' . implode(', ', $brochureTitles) : $kind;
        $saved = fputcsv($fh, array_map('csv_cell', array_merge([$id, $when, $name, $email, $phone, $projectLabel], array_values($answers), [$type, $visitTime, $message, $page, $source, 'yes']))) !== false;
        flock($fh, LOCK_UN);
    }
    fclose($fh);
}

// ---- 2. Email it ----
$mailed = false;
if ($SEND_TO !== '' && $SEND_FROM !== '' && function_exists('mail')) {
    $subject = ($brochures ? 'Brochure download: ' . implode(', ', $brochureTitles) : 'Website enquiry: ' . $projectLabel) . ' (' . $name . ')';
    $whatsapp = ($body['contactVia'] ?? '') === 'whatsapp' ? ' (WhatsApp: https://wa.me/' . preg_replace('/\D/', '', $phone) . ')' : '';
    $lines = [
        'Name: ' . $name,
        'Email: ' . $email,
        'Mobile: ' . $phone . $whatsapp,
        'Project: ' . $projectLabel,
        $brochures ? 'Brochures requested: ' . implode(', ', $brochureTitles) : null,
    ];
    foreach ($QUESTIONS as $key => $q) $lines[] = $q[0] . ': ' . $answers[$key];
    $lines = array_merge($lines, [
        'Preferred visit time: ' . ($visitTime ?: '-'),
        'Message: ' . ($message ?: '-'),
        '',
        'Page: ' . ($page ?: '-'),
        'Received: ' . $when,
        'Reference: ' . $id,
        'The visitor agreed to be contacted about this enquiry.',
    ]);
    $headers = [
        'From: Squarefoot Realty website <' . $SEND_FROM . '>',
        'Reply-To: ' . $email,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
    ];
    $lines = array_values(array_filter($lines, function ($l) { return $l !== null; }));
    $mailed = @mail($SEND_TO, '=?UTF-8?B?' . base64_encode($subject) . '?=', implode("\r\n", $lines), implode("\r\n", $headers), '-f' . $SEND_FROM);
}

if (!$saved && !$mailed) {
    reply(502, ['ok' => false, 'error' => "We couldn't send your enquiry right now. Please try again in a moment."]);
}

$result = ['ok' => true, 'id' => $id];

// The enquiry is safely stored: now, and only now, hand out the brochure links.
if ($brochures) {
    $downloads = [];
    foreach ($brochures as $b) {
        $info = $brochureMap[$b];
        $url = sft_download_url($b);
        if ($url === null) continue;
        $downloads[] = [
            'slug' => $b,
            'title' => (string) ($info['title'] ?? $b),
            'project' => (string) ($info['project'] ?? ''),
            'pages' => (int) ($info['pages'] ?? 0),
            'bytes' => (int) filesize($info['path']),
            'downloadName' => (string) ($info['name'] ?? ($b . '.pdf')),
            'url' => $url,
        ];
    }
    if ($downloads) {
        $result['downloads'] = $downloads;
        $result['downloadUrl'] = $downloads[0]['url'];
        $result['projectName'] = $downloads[0]['project'];
        sft_unlock(array_column($downloads, 'slug'));
    }
}
if ($submissionId !== '') {
    $seen[$submissionId] = $result;
    if (count($seen) > 300) $seen = array_slice($seen, -300, null, true);
    write_json($seenFile, $seen);
}
reply(200, $result);
