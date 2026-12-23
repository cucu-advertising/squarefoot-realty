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
 *
 * Mobile check (mirrors src/lib/otp.ts): when MSG91 is set up in enquiry.php, the visitor
 * gets a one-time code by SMS and the enquiry goes ahead only with the right code. Codes go to
 * Indian mobile numbers only. If the provider cannot send a code, the enquiry is still accepted
 * and marked "not checked", so a provider problem never loses a lead.
 */

// ---- Settings: the lines at the top of enquiry.php ----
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
$MSG91_AUTHKEY = sft_setting('MSG91_AUTHKEY');
$MSG91_OTP_TEMPLATE = sft_setting('MSG91_OTP_TEMPLATE');
$SMS_ON = $MSG91_AUTHKEY !== '' && $MSG91_OTP_TEMPLATE !== '';

// ---- Sending the SMS code through MSG91 (mirrors src/lib/sms.ts) ----
// Written to MSG91's SendOTP specification (docs.msg91.com/otp/sendotp.openapi.yml): POST
// /api/v5/otp with the authkey in an "authkey" header; template_id, mobile (country code + number,
// digits only) and our own code as query parameters. Success is {"type":"success"}; failures are
// {"type":"error","message":...}, sometimes with HTTP 200.
// Returns [true, ''] or [false, 'why'] (the reason goes into the lead email for whoever looks after the site).
function sft_sms_send($authkey, $template, $mobile, $code) {
    $base = rtrim(getenv('SFT_SMS_API_BASE') ?: 'https://control.msg91.com', '/'); // tests only: a local stand-in
    $url = $base . '/api/v5/otp?' . http_build_query([
        'template_id' => $template, 'mobile' => $mobile, 'otp' => $code,
        'otp_length' => strlen($code), 'otp_expiry' => intdiv(OTP_TTL, 60),
    ]);
    $headers = ['authkey: ' . $authkey, 'content-type: application/json', 'accept: application/json'];
    $status = 0;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true, CURLOPT_POSTFIELDS => '{}', CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
        ]);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    } else {
        $ctx = stream_context_create(['http' => [
            'method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => '{}',
            'timeout' => 10, 'ignore_errors' => true,
        ]]);
        $res = @file_get_contents($url, false, $ctx);
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})/', $http_response_header[0], $m)) $status = (int) $m[1];
    }
    if ($res === false || $res === null) return [false, 'could not reach MSG91'];
    $j = json_decode((string) $res, true);
    if (is_array($j) && ($j['type'] ?? '') === 'success') return [true, ''];
    $why = (is_array($j) && is_string($j['message'] ?? null) && $j['message'] !== '') ? $j['message'] : 'HTTP ' . $status;
    return [false, 'MSG91: ' . mb_substr($why, 0, 120)];
}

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
if (count($hits[$ip] ?? []) >= 12) {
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

// ---- Mobile check by SMS code (mirrors src/lib/otp.ts) ----
const OTP_LENGTH = 6;
const OTP_TTL = 600;          // a code works for 10 minutes
const OTP_RESEND = 30;        // seconds before another code can be asked for
const OTP_TRIES = 5;          // wrong tries per code
const OTP_PHONE_PER_DAY = 5;  // codes per number per day
const OTP_IP_PER_HOUR = 10;   // codes per visitor per hour
const OTP_DAILY_LIMIT = 300;  // codes per day in all (protects the SMS balance)
const OTP_COOKIE = 'sft_mobile_verified';
const OTP_COOKIE_TTL = 43200; // a checked number needs no new code in this browser for 12 hours

function otp_secret($store) {
    $file = $store . '/otp.key';
    $k = is_file($file) ? trim((string) @file_get_contents($file)) : '';
    if (strlen($k) < 32) {
        $k = bin2hex(random_bytes(32));
        @file_put_contents($file, $k, LOCK_EX);
        @chmod($file, 0600);
    }
    return $k;
}
/** Read, change and save otp.json under a lock. $fn gets the state and returns [new state, result]. */
function otp_state($store, $fn) {
    $fh = @fopen($store . '/otp.json', 'c+');
    if (!$fh) return $fn([])[1];
    flock($fh, LOCK_EX);
    $state = json_decode((string) stream_get_contents($fh), true);
    list($state, $result) = $fn(is_array($state) ? $state : []);
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($state));
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    return $result;
}
function b64url($s) { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function otp_cookie_phone($secret) {
    $t = (string) ($_COOKIE[OTP_COOKIE] ?? '');
    $p = explode('.', $t);
    if (count($p) !== 2 || !hash_equals(b64url(hash_hmac('sha256', $p[0], $secret, true)), $p[1])) return '';
    $d = json_decode((string) base64_decode(strtr($p[0], '-_', '+/')), true);
    return (is_array($d) && ($d['exp'] ?? 0) > time() && is_string($d['ph'] ?? null)) ? $d['ph'] : '';
}
function otp_set_cookie($phone, $secret) {
    $body = b64url(json_encode(['ph' => $phone, 'exp' => time() + OTP_COOKIE_TTL]));
    setcookie(OTP_COOKIE, $body . '.' . b64url(hash_hmac('sha256', $body, $secret, true)), [
        'expires' => time() + OTP_COOKIE_TTL, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);
}
function pretty_phone($p) { return preg_match('/^\+91\d{10}$/', $p) ? '+91 ' . substr($p, 3, 5) . ' ' . substr($p, 8) : $p; }
function code_sent($phone, $wait) {
    reply(200, ['ok' => false, 'otp' => ['to' => pretty_phone($phone), 'length' => OTP_LENGTH, 'resendIn' => max(0, (int) $wait)]]);
}
function code_refused($status, $msg, $field = true) {
    reply($status, ['ok' => false, 'error' => $msg] + ($field ? ['fields' => ['otp' => $msg]] : []));
}

$mobileCheck = 'off';  // verified | off | international | send-failed | daily-limit
$mobileDetail = '';
if ($SMS_ON) {
    $secret = otp_secret($store);
    $who = hash_hmac('sha256', 'phone|' . $phone, $secret);
    $code = preg_replace('/\D/', '', is_string($body['otp'] ?? null) ? $body['otp'] : '');
    if (!preg_match('/^\+91[6-9]\d{9}$/', $phone)) {
        $mobileCheck = 'international';
    } elseif (otp_cookie_phone($secret) === $phone) {
        $mobileCheck = 'verified';
    } elseif ($code !== '') {
        // The visitor typed the code: check it against the one sent to this number.
        $hash = hash_hmac('sha256', 'otp|' . $phone . '|' . $code, $secret);
        $result = otp_state($store, function ($s) use ($who, $hash, $code) {
            $c = $s['codes'][$who] ?? null;
            if (!$c || $c['exp'] < time()) return [$s, 'expired'];
            if ($c['tries'] >= OTP_TRIES) return [$s, 'tries'];
            $s['codes'][$who]['tries']++;
            if (strlen($code) !== OTP_LENGTH || !hash_equals($c['h'], $hash)) return [$s, 'wrong:' . (OTP_TRIES - $c['tries'] - 1)];
            unset($s['codes'][$who]); // a code works once
            return [$s, 'ok'];
        });
        if ($result === 'expired') code_refused(422, 'This code has expired. Please ask for a new one.');
        if ($result === 'tries') code_refused(422, 'Too many tries. Please ask for a new code.');
        if (strpos($result, 'wrong:') === 0) {
            $left = (int) substr($result, 6);
            code_refused(422, $left > 0 ? 'That code is not right. ' . $left . ($left === 1 ? ' try' : ' tries') . ' left.' : 'That code is not right. Please ask for a new code.');
        }
        $mobileCheck = 'verified';
        otp_set_cookie($phone, $secret);
    } else {
        // No code yet: send one. A repeat of the same request shortly after gets the code already sent.
        $resend = ($body['otpResend'] ?? false) === true;
        $plan = otp_state($store, function ($s) use ($who, $ip, $resend) {
            $now = time();
            foreach (($s['codes'] ?? []) as $k => $c) if ($c['exp'] < $now) unset($s['codes'][$k]);
            foreach (($s['sends'] ?? []) as $k => $list) {
                $keep = array_values(array_filter($list, function ($t) use ($now) { return $now - $t < 86400; }));
                if ($keep) $s['sends'][$k] = $keep; else unset($s['sends'][$k]);
            }
            $last = $s['codes'][$who]['at'] ?? 0;
            $since = $last ? $now - $last : PHP_INT_MAX;
            if ($last && !$resend && $since < OTP_TTL - 60) return [$s, ['again', OTP_RESEND - $since]];
            if ($since < OTP_RESEND) return [$s, ['wait', OTP_RESEND - $since]];
            $perIp = array_filter($s['sends']['ip:' . $ip] ?? [], function ($t) use ($now) { return $now - $t < 3600; });
            if (count($s['sends']['p:' . $who] ?? []) >= OTP_PHONE_PER_DAY || count($perIp) >= OTP_IP_PER_HOUR) return [$s, ['limit', 0]];
            $today = gmdate('Y-m-d');
            if (($s['day'] ?? '') !== $today) { $s['day'] = $today; $s['count'] = 0; }
            if ($s['count'] >= OTP_DAILY_LIMIT) return [$s, ['daily', 0]];
            $s['count']++;
            $s['sends']['p:' . $who][] = $now;
            $s['sends']['ip:' . $ip][] = $now;
            return [$s, ['send', 0]];
        });
        if ($plan[0] === 'again') code_sent($phone, $plan[1]);
        if ($plan[0] === 'wait') code_refused(429, 'Please wait ' . $plan[1] . ' seconds before asking for another code.', false);
        if ($plan[0] === 'limit') code_refused(429, 'We have already sent several codes. Please try again later, or call us.', false);
        if ($plan[0] === 'daily') {
            $mobileCheck = 'daily-limit';
        } else {
            $otp = str_pad((string) random_int(0, 10 ** OTP_LENGTH - 1), OTP_LENGTH, '0', STR_PAD_LEFT);
            list($ok, $err) = sft_sms_send($MSG91_AUTHKEY, $MSG91_OTP_TEMPLATE, substr($phone, 1), $otp);
            if ($ok) {
                $hash = hash_hmac('sha256', 'otp|' . $phone . '|' . $otp, $secret);
                otp_state($store, function ($s) use ($who, $hash) {
                    $s['codes'][$who] = ['h' => $hash, 'exp' => time() + OTP_TTL, 'tries' => 0, 'at' => time()];
                    return [$s, null];
                });
                code_sent($phone, OTP_RESEND);
            }
            error_log('[lead.php] SMS code not sent: ' . $err);
            $mobileCheck = 'send-failed';
            $mobileDetail = $err;
        }
    }
}
function mobile_check_label($check, $detail) {
    switch ($check) {
        case 'verified': return 'Yes, by SMS code';
        case 'international': return 'Not checked (SMS codes go to Indian mobile numbers only)';
        case 'send-failed': return 'Not checked (the SMS code could not be sent' . ($detail !== '' ? ': ' . $detail : '') . ')';
        case 'daily-limit': return "Not checked (today's limit of " . OTP_DAILY_LIMIT . ' SMS codes was reached)';
        default: return 'Not checked (the SMS check is switched off)';
    }
}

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
$lock = @fopen($store . '/leads.lock', 'c');
if ($lock) flock($lock, LOCK_EX);
// A file started before the mobile check existed gets the new column's title (its rows stay as they are).
if (is_file($csv)) {
    $all = (string) @file_get_contents($csv);
    $nl = strpos($all, "\n");
    if ($nl !== false && strpos(substr($all, 0, $nl), 'mobile verified') === false) {
        $upgraded = rtrim(substr($all, 0, $nl), "\r") . ",\"mobile verified\"\n" . substr($all, $nl + 1);
        if (@file_put_contents($csv . '.tmp', $upgraded) === strlen($upgraded)) @rename($csv . '.tmp', $csv);
    }
}
$new = !is_file($csv);
$fh = @fopen($csv, 'a');
if ($fh) {
    $questionTitles = array_map(function ($q) { return strtolower($q[0]); }, array_values($QUESTIONS));
    if ($new) fputcsv($fh, array_merge(['id', 'received', 'name', 'email', 'phone', 'project'], $questionTitles, ['type', 'visit time', 'message', 'page', 'source', 'consent', 'mobile verified']));
    $type = $brochures ? 'brochure: ' . implode(', ', $brochureTitles) : $kind;
    $verifiedCell = [
        'verified' => 'yes',
        'international' => 'no (international number)',
        'send-failed' => 'no (SMS not sent' . ($mobileDetail !== '' ? ': ' . $mobileDetail : '') . ')',
        'daily-limit' => 'no (daily SMS limit reached)',
    ][$mobileCheck] ?? 'no (check switched off)';
    $saved = fputcsv($fh, array_map('csv_cell', array_merge([$id, $when, $name, $email, $phone, $projectLabel], array_values($answers), [$type, $visitTime, $message, $page, $source, 'yes', $verifiedCell]))) !== false;
    fclose($fh);
}
if ($lock) { flock($lock, LOCK_UN); fclose($lock); }

// ---- 2. Email it ----
$mailed = false;
if ($SEND_TO !== '' && $SEND_FROM !== '' && function_exists('mail')) {
    $subject = ($brochures ? 'Brochure download: ' . implode(', ', $brochureTitles) : 'Website enquiry: ' . $projectLabel) . ' (' . $name . ')';
    $whatsapp = ($body['contactVia'] ?? '') === 'whatsapp' ? ' (WhatsApp: https://wa.me/' . preg_replace('/\D/', '', $phone) . ')' : '';
    $lines = [
        'Name: ' . $name,
        'Email: ' . $email,
        'Mobile: ' . $phone . $whatsapp,
        $SMS_ON ? 'Mobile verified: ' . mobile_check_label($mobileCheck, $mobileDetail) : null,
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
