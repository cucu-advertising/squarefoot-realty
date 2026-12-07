<?php
/**
 * Squarefoot Realty: serves a brochure PDF to a visitor who has sent the brochure form.
 *   /brochure.php?b=<brochure>&t=<signed link from enquiry.php>
 * Without a valid link (or the 12-hour cookie from the same enquiry) nothing is sent: people
 * are taken to the brochure form instead.
 */

header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: private, no-store');

function brochure_fail($status, $message) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $message]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') brochure_fail(405, 'Method not allowed.');

$lib = __DIR__ . '/sft-brochures/lib.php';
if (!is_file($lib)) brochure_fail(404, 'Not found.');
require $lib;

$slug = is_string($_GET['b'] ?? null) ? $_GET['b'] : '';
$map = sft_brochure_map();
if (!preg_match('/^[a-z0-9-]{1,40}$/', $slug) || !isset($map[$slug])) brochure_fail(404, 'Not found.');
$brochure = $map[$slug];

$link = sft_token_read($_GET['t'] ?? null);
$allowed = (is_array($link) && ($link['b'] ?? null) === $slug) || in_array($slug, sft_unlocked(), true);

if (!$allowed) {
    // Not unlocked (or the link has expired): send people to the form, with this brochure ticked.
    if (stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'text/html') !== false) {
        header('Location: /brochures/?project=' . rawurlencode($slug), true, 303);
        exit;
    }
    brochure_fail(403, 'Please share your details on the brochure page to download this brochure.');
}

$name = preg_replace('/[^A-Za-z0-9._-]/', '-', (string) ($brochure['name'] ?? ($slug . '.pdf')));
while (ob_get_level()) ob_end_clean();
header('Content-Type: application/pdf');
header('Content-Length: ' . filesize($brochure['path']));
header('Content-Disposition: attachment; filename="' . $name . '"');
if ($method === 'HEAD') exit;
@set_time_limit(0);
readfile($brochure['path']);
