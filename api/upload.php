<?php
// Prima jednu fotografiju (velika + sličica, obje WebP, već smanjene u pregledniku).
require __DIR__ . '/_lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Pogrešan zahtjev.', 405);
require_login();
$b = body();

function decode_webp(string $dataUrl): string {
    if (!preg_match('#^data:image/webp;base64,#', $dataUrl)) fail('Fotografija mora biti u WebP formatu.');
    $bin = base64_decode(substr($dataUrl, strpos($dataUrl, ',') + 1), true);
    if ($bin === false || strlen($bin) > MAX_IMAGE_BYTES) fail('Fotografija je prevelika ili oštećena.');
    if (substr($bin, 0, 4) !== 'RIFF' || substr($bin, 8, 4) !== 'WEBP') fail('Datoteka nije ispravna slika.');
    return $bin;
}
$full = decode_webp((string)($b['full'] ?? ''));
$thumb = decode_webp((string)($b['thumb'] ?? ''));
$w = max(1, (int)($b['w'] ?? 0)); $h = max(1, (int)($b['h'] ?? 0));

$year = date('Y');
$dir = ROOT . "/media/uploads/$year";
if (!is_dir($dir) && !mkdir($dir, 0775, true)) fail('Ne mogu stvoriti mapu za fotografije.', 500);
$name = date('md-His') . '-' . bin2hex(random_bytes(3));
if (file_put_contents("$dir/$name.webp", $full) === false || file_put_contents("$dir/$name-t.webp", $thumb) === false)
    fail('Spremanje fotografije nije uspjelo.', 500);
out(['ok' => true, 'image' => ["uploads/$year/$name", $w, $h]]);
