<?php
require __DIR__ . '/_lib.php';
out([
    'ok' => true,
    'php' => true,
    'setup' => config() === null,
    'user' => $_SESSION['user'] ?? null,
    'csrf' => csrf(),
]);
