$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$database = Join-Path ([System.IO.Path]::GetTempPath()) ('relais-fixture-' + [guid]::NewGuid().ToString('N') + '.sqlite')
$password = 'RelaisDemo!2026-fixture'
$previousDb = $env:RELAIS_COMMERCE_DB
$previousEnv = $env:APP_ENV
$previousSecret = $env:APP_SECRET
$previousDebug = $env:APP_DEBUG
$previousRuntimeOptions = $env:APP_RUNTIME_OPTIONS

try {
    $env:RELAIS_COMMERCE_DB = $database
    $env:APP_ENV = 'test'
    $env:APP_DEBUG = '0'
    $env:APP_SECRET = [guid]::NewGuid().ToString('N')
    $env:APP_RUNTIME_OPTIONS = '{"disable_dotenv":true}'
    Push-Location $root
    php -d xdebug.mode=off -d variables_order=EGPCS bin/console app:fixtures:commerce-demo --force --password=$password --seed=20261129 --no-interaction
    if ($LASTEXITCODE -ne 0) { throw 'La fixture a échoué.' }

    $report = @'
from pathlib import Path
import os, sqlite3
db = Path(os.environ['RELAIS_COMMERCE_DB']).resolve(strict=True)
with sqlite3.connect(db) as con:
    clients = con.execute("SELECT COUNT(*) FROM account WHERE role = 'client' AND enabled = 1 AND archived_at IS NULL").fetchone()[0]
    zones = con.execute("SELECT COUNT(*) FROM commercial_zone WHERE active = 1").fetchone()[0]
    orders = con.execute("SELECT COUNT(*) FROM sales_order").fetchone()[0]
    quotes = con.execute("SELECT COUNT(*) FROM quote").fetchone()[0]
    per_client = [row[0] for row in con.execute("SELECT COUNT(*) FROM sales_order GROUP BY account_id")]
    pending = con.execute("SELECT COUNT(*) FROM sales_order WHERE status = 'new'").fetchone()[0]
    events = con.execute("SELECT COUNT(*) FROM sales_order_event").fetchone()[0]
    integrity = con.execute('PRAGMA integrity_check').fetchone()[0]
if clients != 15 or zones < 5 or quotes != 5 or len(per_client) != 15 or min(per_client) < 3 or max(per_client) > 6 or orders != sum(per_client) or pending < 1 or events < 1 or integrity != 'ok':
    raise SystemExit(f'Échec fixture: clients={clients}, zones={zones}, commandes={orders}, devis={quotes}, repartition={per_client}, reçues={pending}, événements={events}, intégrité={integrity}')
print(f'Fixture validée: {clients} clients, {zones} zones, {orders} commandes, {quotes} devis, {pending} reçues, {events} événements.')
'@
    $report | python -
    if ($LASTEXITCODE -ne 0) { throw 'Les contrôles SQL de la fixture ont échoué.' }
}
finally {
    Pop-Location -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $database -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath ($database + '-journal') -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath ($database + '-wal') -Force -ErrorAction SilentlyContinue
    if ($null -eq $previousDb) { Remove-Item Env:RELAIS_COMMERCE_DB -ErrorAction SilentlyContinue } else { $env:RELAIS_COMMERCE_DB = $previousDb }
    if ($null -eq $previousEnv) { Remove-Item Env:APP_ENV -ErrorAction SilentlyContinue } else { $env:APP_ENV = $previousEnv }
    if ($null -eq $previousSecret) { Remove-Item Env:APP_SECRET -ErrorAction SilentlyContinue } else { $env:APP_SECRET = $previousSecret }
    if ($null -eq $previousDebug) { Remove-Item Env:APP_DEBUG -ErrorAction SilentlyContinue } else { $env:APP_DEBUG = $previousDebug }
    if ($null -eq $previousRuntimeOptions) { Remove-Item Env:APP_RUNTIME_OPTIONS -ErrorAction SilentlyContinue } else { $env:APP_RUNTIME_OPTIONS = $previousRuntimeOptions }
}
