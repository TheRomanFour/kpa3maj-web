<?php
// Dodavanje nove vrste događanja (npr. „Hodočašća”).
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
require_login();
$label = trim(strip_tags((string)(body()['label'] ?? '')));
if ($label === '' || mb_strlen($label) > 40) fail('Naziv vrste: 1–40 znakova.');
$file = ROOT . '/data/vrste.json';
$fp = fopen($file, 'c+'); if (!$fp) fail('Datoteka s vrstama nije dostupna za pisanje.', 500);
flock($fp, LOCK_EX);
$vrste = json_decode(stream_get_contents($fp) ?: '[]', true) ?: [];
foreach ($vrste as $v) if (mb_strtolower($v['label']) === mb_strtolower($label)) { flock($fp, LOCK_UN); out(['ok' => true, 'vrsta' => $v]); }
$id = slugify($label) ?: 'vrsta'; $base = $id; $n = 2;
while (in_array($id, array_column($vrste, 'id'), true)) $id = $base . '-' . $n++;
$new = ['id' => $id, 'label' => $label];
// „Ostalo” ostaje zadnje
$last = end($vrste);
if ($last && $last['id'] === 'ostalo') array_splice($vrste, count($vrste) - 1, 0, [$new]); else $vrste[] = $new;
ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($vrste, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
flock($fp, LOCK_UN); fclose($fp);
out(['ok' => true, 'vrsta' => $new]);
