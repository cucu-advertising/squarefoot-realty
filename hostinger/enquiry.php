<?php
/**
 * Squarefoot Realty: the email settings for website enquiries (ordinary PHP hosting such as
 * Hostinger). The enquiry forms post to lead.php, which reads the two lines below.
 *
 * Website updates never include this file, so the settings you enter here stay put.
 */

// ===================== SETTINGS: edit these two lines =====================
// The inbox that should receive enquiries (any address; separate several with commas).
$SEND_TO = '';
// A mailbox on THIS domain that you created in hPanel → Emails, e.g. enquiries@yourdomain.in.
// (Mail sent "from" an address that does not exist on the domain usually lands in spam.)
$SEND_FROM = '';
// ==========================================================================

// Anything posted here directly is handled by lead.php.
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'enquiry.php') require __DIR__ . '/lead.php';
