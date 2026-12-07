<?php
/**
 * Squarefoot Realty: shared helpers for the gated brochure downloads on PHP hosting.
 * Used by enquiry.php (which hands out the download links) and brochure.php (which serves them).
 *
 * This folder is locked (its own .htaccess and the site .htaccess both refuse web requests), and
 * the PDFs in it have unguessable names. A brochure is served only by brochure.php, and only with
 *  - a signed download link (valid 15 minutes) returned after a successful enquiry, or
 *  - the signed cookie set by that same enquiry (valid 12 hours, this browser only).
 */

if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) {
    http_response_code(404);
    exit;
}

const SFT_DOWNLOAD_TTL = 900;      // 15 minutes
const SFT_SESSION_TTL = 43200;     // 12 hours
const SFT_COOKIE = 'sf_brochures';

/** Private folder outside public_html (same place enquiry.php keeps the enquiries). */
function sft_store_dir() {
    $publicHtml = dirname(__DIR__);
    $store = dirname($publicHtml) . '/website-enquiries';
    if (!is_dir($store)) @mkdir($store, 0750, true);
    if (is_dir($store) && is_writable($store)) return $store;
    $store = $publicHtml . '/.enquiries';
    if (!is_dir($store)) @mkdir($store, 0750, true);
    if (!file_exists($store . '/.htaccess')) @file_put_contents($store . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");
    return (is_dir($store) && is_writable($store)) ? $store : null;
}

/** The secret that signs download links, made once on first use and kept in the private folder. */
function sft_key() {
    static $key = null;
    if ($key !== null) return $key;
    $store = sft_store_dir();
    if (!$store) return $key = '';
    $file = $store . '/.brochure-key';
    $fh = @fopen($file, 'x'); // create only if it does not exist yet
    if ($fh) {
        fwrite($fh, bin2hex(random_bytes(32)));
        fclose($fh);
        @chmod($file, 0600);
    }
    $k = trim((string) @file_get_contents($file));
    return $key = (strlen($k) >= 32 ? $k : '');
}

/** Brochures uploaded with the site: slug => [file, name, title, project, pages, bytes]. */
function sft_brochure_map() {
    $file = __DIR__ . '/map.php';
    $map = is_file($file) ? include $file : [];
    if (!is_array($map)) return [];
    $out = [];
    foreach ($map as $slug => $b) {
        $path = __DIR__ . '/' . basename((string) ($b['file'] ?? ''));
        if (preg_match('/^[a-z0-9-]{1,40}$/', (string) $slug) && is_file($path)) $out[$slug] = $b + ['path' => $path];
    }
    return $out;
}

function sft_b64($s) { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function sft_unb64($s) { return base64_decode(strtr($s, '-_', '+/'), true); }

function sft_token_make(array $payload, $ttl) {
    $key = sft_key();
    if ($key === '') return null;
    $body = sft_b64(json_encode($payload + ['exp' => time() + $ttl]));
    return $body . '.' . sft_b64(hash_hmac('sha256', $body, $key, true));
}

function sft_token_read($token) {
    if (!is_string($token) || strlen($token) > 2000 || substr_count($token, '.') !== 1) return null;
    $key = sft_key();
    if ($key === '') return null;
    list($body, $sig) = explode('.', $token);
    if (!hash_equals(sft_b64(hash_hmac('sha256', $body, $key, true)), $sig)) return null;
    $data = json_decode((string) sft_unb64($body), true);
    if (!is_array($data) || !is_int($data['exp'] ?? null) || $data['exp'] < time()) return null;
    return $data;
}

/** Brochures this browser has unlocked (from the signed cookie). */
function sft_unlocked() {
    $data = sft_token_read($_COOKIE[SFT_COOKIE] ?? null);
    return (is_array($data) && is_array($data['bs'] ?? null)) ? array_values(array_filter($data['bs'], 'is_string')) : [];
}

function sft_https() {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'
        || (int) ($_SERVER['SERVER_PORT'] ?? 0) === 443;
}

/** Unlocks these brochures for this browser for 12 hours (cookie sent only to brochure.php). */
function sft_unlock(array $slugs) {
    $all = array_values(array_unique(array_merge(sft_unlocked(), $slugs)));
    $token = sft_token_make(['bs' => $all], SFT_SESSION_TTL);
    if ($token === null) return;
    setcookie(SFT_COOKIE, $token, [
        'expires' => time() + SFT_SESSION_TTL,
        'path' => '/brochure.php',
        'secure' => sft_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** One signed download link for one brochure. */
function sft_download_url($slug) {
    $token = sft_token_make(['b' => $slug], SFT_DOWNLOAD_TTL);
    return $token === null ? null : '/brochure.php?b=' . rawurlencode($slug) . '&t=' . rawurlencode($token);
}
