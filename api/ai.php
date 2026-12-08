<?php
// AI pomoćnik (Gemini) na Plus Hostingu: ključ je na serveru, urednici ga ne trebaju.
// action=setkey  { key }          – sprema ključ u config.local.php
// action=status                   – postoji li ključ
// action=generate { model, body } – prosljeđuje zahtjev Geminiju
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
require_login();
$b = body();
$cfg = config() ?: [];
$action = $b['action'] ?? 'generate';

if ($action === 'status') out(['ok' => true, 'hasKey' => !empty($cfg['ai_key'])]);

if ($action === 'setkey') {
    $key = trim((string)($b['key'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9_.\-]{20,200}$/', $key)) fail('Ključ ne izgleda ispravno.');
    $cfg['ai_key'] = $key;
    $php = "<?php\n// Generirano " . date('c') . ". Ne objavljivati na GitHubu.\nreturn " . var_export($cfg, true) . ";\n";
    if (file_put_contents(CONFIG_FILE, $php, LOCK_EX) === false) fail('Ne mogu zapisati api/config.local.php.', 500);
    out(['ok' => true]);
}

if (empty($cfg['ai_key'])) out(['ok' => false, 'code' => 'nokey', 'error' => 'AI ključ još nije postavljen na serveru.'], 409);
$model = (string)($b['model'] ?? '');
if (!preg_match('/^[a-z0-9.\-]{3,60}$/', $model)) fail('Neispravan model.');
$payload = json_encode($b['body'] ?? [], JSON_UNESCAPED_UNICODE);
if (strlen($payload) > 8 * 1024 * 1024) fail('Zahtjev je prevelik. Pošalji manje fotografija.');
$endpoint = $cfg['ai_endpoint'] ?? 'https://generativelanguage.googleapis.com/v1beta/models/';

$ctx = stream_context_create(['http' => [
    'method' => 'POST',
    'header' => "Content-Type: application/json\r\nx-goog-api-key: " . $cfg['ai_key'] . "\r\n",
    'content' => $payload,
    'timeout' => 60,
    'ignore_errors' => true,
]]);
$res = @file_get_contents($endpoint . $model . ':generateContent', false, $ctx);
if ($res === false) fail('Server se ne može spojiti na AI uslugu.', 502);
$status = 200;
foreach ($http_response_header ?? [] as $h) if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) $status = (int)$m[1];
out(['ok' => $status < 400, 'status' => $status, 'data' => json_decode($res, true)], 200);
