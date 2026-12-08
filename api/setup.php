<?php
// Prvo postavljanje: radi SAMO dok config.local.php ne postoji.
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
if (config() !== null) fail('Admin je već postavljen.', 403);
$b = body();
$user = trim((string)($b['user'] ?? ''));
$pass = (string)($b['pass'] ?? '');
if (!preg_match('/^[a-zA-Z0-9._-]{3,30}$/', $user)) fail('Korisničko ime: 3–30 znakova, slova, brojke, točka ili crtica.');
if (mb_strlen($pass) < 10) fail('Lozinka mora imati barem 10 znakova.');
$cfg = "<?php\n// Generirano " . date('c') . ". Ne objavljivati na GitHubu.\nreturn " . var_export(['users' => [$user => password_hash($pass, PASSWORD_DEFAULT)]], true) . ";\n";
if (file_put_contents(CONFIG_FILE, $cfg, LOCK_EX) === false) fail('Ne mogu zapisati api/config.local.php – provjeri dozvole pisanja za mapu api.', 500);
session_regenerate_id(true);
$_SESSION['user'] = $user;
out(['ok' => true, 'user' => $user, 'csrf' => csrf()]);
