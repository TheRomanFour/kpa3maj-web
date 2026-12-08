<?php
// Mjerenja temperature mora ispred kluba (data/mjerenja.json)
// action=add { item }  ·  action=delete { id }
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
require_login();
$b = body();
$file = ROOT . '/data/mjerenja.json';
$fp = fopen($file, 'c+'); if (!$fp) fail('Datoteka s mjerenjima nije dostupna za pisanje.', 500);
flock($fp, LOCK_EX);
$list = json_decode(stream_get_contents($fp) ?: '[]', true) ?: [];
$action = $b['action'] ?? 'add';

if ($action === 'delete') {
    $id = (string)($b['id'] ?? '');
    $list = array_values(array_filter($list, fn($m) => ($m['id'] ?? '') !== $id));
} else {
    $it = (array)($b['item'] ?? []);
    $vrijeme = (string)($it['vrijeme'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/', $vrijeme)) { flock($fp, LOCK_UN); fail('Neispravno vrijeme mjerenja.'); }
    $tocke = [];
    foreach ((array)($it['tocke'] ?? []) as $p) {
        $z = (float)($p['z'] ?? -1); $t = (float)($p['t'] ?? -99);
        if ($z >= 0 && $z <= 100 && $t > -2 && $t < 35) $tocke[] = ['z' => round($z, 1), 't' => round($t, 1)];
    }
    if (!$tocke) { flock($fp, LOCK_UN); fail('Upiši barem jednu temperaturu.'); }
    $model = null;
    if (is_array($it['model'] ?? null)) {
        $model = ['t0' => isset($it['model']['t0']) ? round((float)$it['model']['t0'], 1) : null, 'tocke' => []];
        foreach ((array)($it['model']['tocke'] ?? []) as $p) $model['tocke'][] = ['z' => round((float)$p['z'], 1), 't' => round((float)$p['t'], 1)];
    }
    $list[] = ['id' => bin2hex(random_bytes(5)), 'vrijeme' => $vrijeme, 'tocke' => $tocke, 'model' => $model,
               'napomena' => mb_substr(trim(strip_tags((string)($it['napomena'] ?? ''))), 0, 200), 'autor' => $_SESSION['user']];
    usort($list, fn($a, $b) => strcmp($b['vrijeme'], $a['vrijeme']));
}
ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . "\n");
flock($fp, LOCK_UN); fclose($fp);
out(['ok' => true, 'list' => $list]);
