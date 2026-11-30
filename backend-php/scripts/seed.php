<?php
/** php scripts/seed.php  Migrates, then loads the synthetic demo data (solar homes and the recycling pilot) once. */
require dirname(__DIR__) . '/vendor/autoload.php';

App\Config\Env::load(dirname(__DIR__));
App\Migrations\Migrator::run();
echo json_encode(App\Services\Simulator\WasteSeeder::seed(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;
