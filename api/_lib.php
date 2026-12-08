<?php
// KPA "3. maj" – zajedničke funkcije za admin API
declare(strict_types=1);

const ROOT = __DIR__ . '/..';
const NEWS_FILE = ROOT . '/data/vijesti.json';
const CONFIG_FILE = __DIR__ . '/config.local.php';
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

session_name('kpa_admin');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();

function out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['ok' => false, 'error' => $msg], $code); }

function config(): ?array {
    if (!is_file(CONFIG_FILE)) return null;
    $c = include CONFIG_FILE;
    return is_array($c) ? $c : null;
}

function body(): array {
    $raw = file_get_contents('php://input') ?: '';
    $j = json_decode($raw, true);
    return is_array($j) ? $j : [];
}

function csrf(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    return $_SESSION['csrf'];
}

function require_login(): void {
    if (empty($_SESSION['user'])) fail('Prijava je istekla. Prijavi se ponovno.', 401);
    $h = $_SERVER['HTTP_X_CSRF'] ?? '';
    if (!hash_equals($_SESSION['csrf'] ?? '', $h)) fail('Sigurnosna provjera nije prošla. Osvježi stranicu.', 403);
}

/** Čita i zapisuje vijesti uz zaključavanje datoteke. $fn dobiva niz vijesti i vraća novi niz. */
function with_news(callable $fn) {
    $fp = fopen(NEWS_FILE, 'c+');
    if (!$fp) fail('Datoteka s vijestima nije dostupna za pisanje.', 500);
    flock($fp, LOCK_EX);
    $items = json_decode(stream_get_contents($fp) ?: '[]', true) ?: [];
    $res = $fn($items);
    if (is_array($res) && isset($res['items'])) {
        $new = $res['items'];
        usort($new, fn($a, $b) => strcmp($b['date'], $a['date']));
        $json = json_encode(array_values($new), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n";
        // sigurnosne kopije prije zapisa: zadnja verzija + dnevna kopija (stanje prije prve promjene u danu)
        @copy(NEWS_FILE, ROOT . '/data/vijesti.backup.json');
        $arh = ROOT . '/data/arhiva';
        if (!is_dir($arh)) @mkdir($arh, 0775, true);
        $daily = $arh . '/vijesti-' . date('Y-m-d') . '.json';
        if (!is_file($daily)) @copy(NEWS_FILE, $daily);
        ftruncate($fp, 0); rewind($fp); fwrite($fp, $json); fflush($fp);
        split_news($new);
    }
    flock($fp, LOCK_UN); fclose($fp);
    return $res;
}

/** Vijesti po godinama (data/v/<godina>.json) + sažetak data/v/godine.json – isto što radi .github/scripts/vijesti.py. */
function split_news(array $items): void {
    $dir = ROOT . '/data/v';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $years = [];
    foreach ($items as $it) $years[substr($it['date'], 0, 4)][] = $it;
    krsort($years, SORT_STRING);
    $meta = [];
    foreach ($years as $y => $list) {
        @file_put_contents("$dir/$y.json", json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX);
        $m = ['g' => (string)$y, 'vrste' => [], 'albumi' => []];
        foreach ($list as $it) {
            $c = ($it['cat'] ?? '') ?: 'klub';
            $m['vrste'][$c] = ($m['vrste'][$c] ?? 0) + 1;
            if (!empty($it['images'])) {
                $a = $m['albumi'][$c] ?? [0, 0];
                $m['albumi'][$c] = [$a[0] + 1, $a[1] + count($it['images'])];
            }
        }
        $m['vrste'] = (object)$m['vrste']; $m['albumi'] = (object)$m['albumi'];
        $meta[] = $m;
    }
    foreach (glob("$dir/[0-9][0-9][0-9][0-9].json") ?: [] as $f) if (!isset($years[basename($f, '.json')])) @unlink($f);
    @file_put_contents("$dir/godine.json", json_encode(['godine' => $meta], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX);
}

function slugify(string $s): string {
    $s = mb_strtolower($s, 'UTF-8');
    $s = strtr($s, ['č' => 'c', 'ć' => 'c', 'ž' => 'z', 'š' => 's', 'đ' => 'd']);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim(substr($s, 0, 50), '-');
}

/** Dopušta samo <a href>, <strong>, <em>; gole URL-ove pretvara u linkove. */
function clean_para(string $p): string {
    $p = trim($p);
    $p = strip_tags($p, '<a><strong><em><b><i>');
    $p = preg_replace_callback('/<a\b[^>]*>/i', function ($m) {
        if (preg_match('/href\s*=\s*"([^"]*)"|href\s*=\s*\'([^\']*)\'/i', $m[0], $h)) {
            $url = html_entity_decode($h[1] ?: ($h[2] ?? ''));
            if (preg_match('#^(https?://|mailto:|tel:|docs/|[a-z0-9_-]+\.html)#i', $url)) {
                $ext = preg_match('#^https?://#i', $url) ? ' target="_blank" rel="noopener"' : '';
                return '<a href="' . htmlspecialchars($url, ENT_QUOTES) . '"' . $ext . '>';
            }
        }
        return '<a>';
    }, $p);
    $p = preg_replace('/<(strong|em|b|i)\b[^>]*>/i', '<$1>', $p);
    if (stripos($p, '<a') === false) {
        $p = preg_replace('#(https?://[^\s<]+[^\s<.,;:!?)])#i', '<a href="$1" target="_blank" rel="noopener">$1</a>', $p);
    }
    return $p;
}
