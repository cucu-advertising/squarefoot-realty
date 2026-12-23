<?php
/**
 * Squarefoot Realty: the settings for website enquiries (ordinary PHP hosting such as Hostinger).
 * The enquiry forms post to lead.php, which reads the lines below.
 *
 * Website updates never include this file, so the settings you enter here stay put.
 */

// ===================== SETTINGS: edit these lines ======================
// The inbox that should receive enquiries (any address; separate several with commas).
$SEND_TO = '';
// A mailbox on THIS domain that you created in hPanel → Emails, e.g. enquiries@yourdomain.in.
// (Mail sent "from" an address that does not exist on the domain usually lands in spam.)
$SEND_FROM = '';

// Mobile check by SMS code (OTP), sent through MSG91 (msg91.com). Leave both empty to keep it off.
// Your MSG91 authkey. It stays in this file on the server: never put it anywhere else.
$MSG91_AUTHKEY = '';
// The ID of your MSG91 OTP template (OTP section of MSG91; its text must contain ##OTP##).
$MSG91_OTP_TEMPLATE = '';
// ==========================================================================

// Anything posted here directly is handled by lead.php.
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'enquiry.php') require __DIR__ . '/lead.php';
