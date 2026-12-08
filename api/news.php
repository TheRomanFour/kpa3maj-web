<?php
// Spremanje (nova ili izmjena) i brisanje vijesti.
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
require_login();
$b = body();
$action = $b['action'] ?? 'save';

if ($action === 'delete') {
    $id = (string)($b['id'] ?? '');
    $found = false;
    with_news(function ($items) use ($id, &$found) {
        $new = array_filter($items, function ($i) use ($id, &$found) { if ($i['id'] === $id) { $found = true; return false; } return true; });
        return ['items' => $new];
    });
    if (!$found) fail('Vijest nije pronađena.', 404);
    out(['ok' => true]);
}

$title = trim(strip_tags((string)($b['title'] ?? '')));
$date = (string)($b['date'] ?? '');
if ($title === '' || mb_strlen($title) > 200) fail('Upiši naslov (do 200 znakova).');
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) fail('Datum nije ispravan.');
$paras = array_values(array_filter(array_map('clean_para', (array)($b['body'] ?? [])), fn($p) => trim(strip_tags($p)) !== ''));
$vrste = json_decode(@file_get_contents(ROOT . '/data/vrste.json') ?: '[]', true) ?: [];
$cat = (string)($b['cat'] ?? 'klub');
if (!in_array($cat, array_column($vrste, 'id'), true)) $cat = 'klub';
$uron = null;
if (is_array($b['uron'] ?? null)) {
    $uron = [];
    foreach (['mjesto' => 's', 'dubina' => 'n', 'trajanje' => 'n', 'tpov' => 'n', 'tdno' => 'n', 'vidljivost' => 'n', 'struja' => 's', 'ronilaca' => 'n', 'uvjeti' => 's', 'napomena' => 's'] as $k => $t) {
        if (!isset($b['uron'][$k]) || $b['uron'][$k] === '') continue;
        $uron[$k] = $t === 'n' ? round((float)$b['uron'][$k], 1) : mb_substr(trim(strip_tags((string)$b['uron'][$k])), 0, 200);
    }
    if ($uron && !empty($b['uron']['procjena'])) {
        $est = array_values(array_intersect((array)$b['uron']['procjena'], ['tpov', 'tdno']));
        if ($est) $uron['procjena'] = $est;
    }
    if (!$uron) $uron = null;
}
$images = [];
foreach ((array)($b['images'] ?? []) as $img) {
    if (!is_array($img) || !isset($img[0]) || !preg_match('#^[A-Za-z0-9/_. -]+$#', (string)$img[0]) || str_contains((string)$img[0], '..')) continue;
    $images[] = [(string)$img[0], (int)($img[1] ?? 0), (int)($img[2] ?? 0)];
}

$id = (string)($b['id'] ?? '');
$saved = null;
with_news(function ($items) use (&$id, $title, $date, $cat, $paras, $images, $uron, &$saved) {
    $existing = array_column($items, 'id');
    if ($id === '' || !in_array($id, $existing, true)) {
        $base = $date . '-' . slugify($title); $id = $base; $n = 2;
        while (in_array($id, $existing, true)) $id = $base . '-' . $n++;
        $items[] = [];
        $k = count($items) - 1;
    } else {
        $k = array_search($id, $existing, true);
    }
    [$y, $m, $d] = explode('-', $date);
    $items[$k] = ['id' => $id, 'date' => $date, 'dateLabel' => "$d.$m.$y.", 'title' => $title, 'cat' => $cat, 'body' => $paras, 'images' => $images] + ($uron ? ['uron' => $uron] : []) + [
                  'author' => $_SESSION['user'], 'updated' => date('c')];
    $saved = $items[$k];
    return ['items' => $items];
});
out(['ok' => true, 'item' => $saved]);
