<?php
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
$cfg = config();
if (!$cfg) fail('Admin još nije postavljen.', 409);
$b = body();
if (($b['action'] ?? '') === 'logout') { $_SESSION = []; session_destroy(); out(['ok' => true]); }

// jednostavna zaštita od pogađanja
$_SESSION['tries'] = ($_SESSION['tries'] ?? 0) + 1;
if ($_SESSION['tries'] > 5) sleep(min(10, $_SESSION['tries'] - 5));

$user = (string)($b['user'] ?? '');
$pass = (string)($b['pass'] ?? '');
$hash = $cfg['users'][$user] ?? null;
if (!$hash || !password_verify($pass, $hash)) fail('Korisničko ime ili lozinka nisu točni.', 401);
session_regenerate_id(true);
$_SESSION['user'] = $user;
$_SESSION['tries'] = 0;
out(['ok' => true, 'user' => $user, 'csrf' => csrf()]);
