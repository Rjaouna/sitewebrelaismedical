param([switch]$DebugServer)

$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Utility -ErrorAction Stop
Set-Location (Split-Path -Parent $PSScriptRoot)
$run = [guid]::NewGuid().ToString('N')
$stem = "var/audit-$run"
$previousDb = $env:RELAIS_COMMERCE_DB
$previousMedia = $env:RELAIS_MEDIA_DIR
$previousEnv = $env:APP_ENV
$previousSecret = $env:APP_SECRET
$previousDebug = $env:APP_DEBUG
$previousRuntimeOptions = $env:APP_RUNTIME_OPTIONS
$previousPassword = $env:RELAIS_AUDIT_PASSWORD
$env:RELAIS_COMMERCE_DB = [IO.Path]::GetFullPath("$stem.sqlite")
$env:RELAIS_MEDIA_DIR = [IO.Path]::GetFullPath("$stem-media")
$env:APP_ENV = if ($DebugServer) { 'dev' } else { 'prod' }
$env:APP_DEBUG = if ($DebugServer) { '1' } else { '0' }
$env:APP_SECRET = [guid]::NewGuid().ToString('N')
$env:APP_RUNTIME_OPTIONS = '{"disable_dotenv":true}'
$env:RELAIS_AUDIT_PASSWORD = [guid]::NewGuid().ToString('N')
$password = $env:RELAIS_AUDIT_PASSWORD
$adminEmail = 'audit-admin@example.test'
$clientEmail = 'audit-client@example.test'
$admin = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$client = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$guest = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$server = $null
$checks = 0

function Check([bool]$Passed, [string]$Message) {
    if (!$Passed) { throw "Échec $Message" }
    $script:checks++
    Write-Host "OK $Message"
}

function Get-Csrf($Page, [string]$Attribute = 'name="token" value') {
    $token = [regex]::Match($Page.Content, "$Attribute=""([0-9a-f]{64})""")
    if (!$token.Success) {
        if ($DebugServer) { $Page.Content | Set-Content -LiteralPath "$stem-error.html" -Encoding utf8 }
        throw "Jeton introuvable HTTP $($Page.StatusCode)"
    }
    return $token.Groups[1].Value
}

function Get-Page([string]$Path, $Session = $guest) {
    Invoke-WebRequest "$origin$Path" -WebSession $Session -SkipHttpErrorCheck -TimeoutSec 12
}

function Post-Json([string]$Path, $Data, $Session = $admin, [string]$Token = $adminToken) {
    Invoke-WebRequest "$origin$Path" -Method Post -WebSession $Session -Headers @{'X-CSRF-Token'=$Token; Accept='application/json'} -ContentType 'application/json' -Body ($Data | ConvertTo-Json -Depth 12 -Compress) -SkipHttpErrorCheck -TimeoutSec 20
}

function Read-Json($Response) {
    $Response.Content | ConvertFrom-Json -AsHashtable
}

function Test-PdfSignature($Response) {
    if ($Response.Content -is [byte[]]) {
        return $Response.Content.Length -ge 5 -and [Text.Encoding]::ASCII.GetString($Response.Content, 0, 5) -eq '%PDF-'
    }

    return ([string] $Response.Content).StartsWith('%PDF-')
}

function Login($Session, [string]$Email, [string]$Password) {
    $token = Get-Csrf (Get-Page '/compte/' $Session)
    Invoke-WebRequest "$origin/compte/" -Method Post -WebSession $Session -Body @{token=$token; email=$Email; password=$Password; return='/compte/'} -SkipHttpErrorCheck -TimeoutSec 12
}

try {
    $cacheContainer = "var/cache/$($env:APP_ENV)/App_Kernel$((Get-Culture).TextInfo.ToTitleCase($env:APP_ENV))Container.php"
    if (Test-Path -LiteralPath $cacheContainer) {
        Write-Host "Cache Symfony existant réutilisé pour le scénario isolé."
    } else {
        php -d xdebug.mode=off -d variables_order=EGPCS bin/console cache:clear --no-warmup
        if ($LASTEXITCODE) { throw 'Le cache Symfony de test ne peut pas être reconstruit.' }
    }
    $legacyScenario = @'
<?php
require 'vendor/autoload.php';
$legacy = new PDO('sqlite:'.getenv('RELAIS_COMMERCE_DB'), options: [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$legacy->exec(<<<'SQL'
    CREATE TABLE account (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, company TEXT NOT NULL,
        secret TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','client')), margin INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1);
    INSERT INTO account VALUES (12, 'historic@example.test', 'Compte historique', 'Archive test', 'disabled-fixture', 'client', 400, 0, 1);
    CREATE TABLE account_registration (account_id INTEGER PRIMARY KEY REFERENCES account(id), ice TEXT NOT NULL, details TEXT NOT NULL,
        submitted_at INTEGER NOT NULL, approved_at INTEGER);
    INSERT INTO account_registration VALUES (12, '000000000000012', '{"activity":"Historique"}', 1500000000, 1500000001);
    SQL);
$legacy = null;
$store = new App\Commerce\Store(getcwd());
$account = new App\Commerce\Accounts($store);
$account->addAdmin('audit-admin@example.test', 'Administration audit', getenv('RELAIS_AUDIT_PASSWORD'), true);
$legacyClient = $account->listClients()[0];
if ($legacyClient['created_at'] !== 1500000000 || $legacyClient['recent'] || $legacyClient['margin'] !== 400 || $legacyClient['details']['activity'] !== 'Historique') {
    exit(1);
}
echo 'OK migration du schéma historique, date, marge, données ICE et badge ancien', PHP_EOL;
try {
    $account->registerClient(['ice'=>'000000000000013','name'=>'Audit','email'=>'historic@example.test','password'=>getenv('RELAIS_AUDIT_PASSWORD'),'confirmation'=>getenv('RELAIS_AUDIT_PASSWORD')], ['company'=>'Autre dossier']);
    exit(1);
} catch (\InvalidArgumentException $error) {
    if ($error instanceof App\Commerce\DuplicateIce || !$account->hasRegistrationForIce('000000000000012') || $account->hasRegistrationForIce('000000000000013')) {
        exit(1);
    }
}
try {
    $account->registerClient(['ice'=>'000000000000012','name'=>'Audit','email'=>'different@example.test','password'=>getenv('RELAIS_AUDIT_PASSWORD'),'confirmation'=>getenv('RELAIS_AUDIT_PASSWORD')], ['company'=>'Autre dossier']);
    exit(1);
} catch (App\Commerce\DuplicateIce) {
    echo 'OK protection transactionnelle contre les doublons ICE ou e-mail, sans création partielle', PHP_EOL;
}
'@
    $legacyScenario | php -d xdebug.mode=off
    if ($LASTEXITCODE) { throw 'Migration du scénario historique en échec.' }
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    $port = $listener.LocalEndpoint.Port
    $listener.Stop()
    $origin = "http://127.0.0.1:$port"
    $server = Start-Process -FilePath (Get-Command php).Source -ArgumentList @('-d','xdebug.mode=off','-d','variables_order=EGPCS','-S',"127.0.0.1:$port",'-t','public') -WindowStyle Hidden -PassThru -RedirectStandardError "$stem.log"
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        try {
            $homepageResponse = Get-Page '/'
            break
        } catch {
            if ($attempt -eq 9) { throw }
            Start-Sleep -Milliseconds 200
        }
    }
    Check ($homepageResponse.StatusCode -eq 200 -and $homepageResponse.Content.Contains('Professionnels de la Santé.')) 'accueil et contenu de production'
    Check ((Get-Page '/admin/api/overview').StatusCode -eq 403) 'API administrateur refusée à un visiteur'
    Check ((Get-Page '/admin/images-clients/00000000000000000000000000000000.webp').StatusCode -eq 403) 'images clients protégées'
    Check ((Get-Page '/cette-page-n-existe-pas/').StatusCode -eq 404) 'page 404 réelle'

    $registration = Get-Page '/compte/inscription/' $client
    $registrationToken = Get-Csrf $registration
    Check ($registration.Content.Contains('data-ice-entry') -and !$registration.Content.Contains('name="shipping_address"')) 'inscription sans saisie des adresses'
    $icePath = '/compte/inscription/entreprise/'
    Check ((Post-Json $icePath @{ice='123'} $client 'invalid').StatusCode -eq 403) 'recherche ICE CSRF refusé'
    Check ((Post-Json $icePath @{ice='123'} $client $registrationToken).StatusCode -eq 422) 'ICE invalide refusé'
    $ice = '003996334000036'
    $lookup = Post-Json $icePath @{ice=$ice} $client $registrationToken
    Check ($lookup.StatusCode -eq 200 -and (Read-Json $lookup).found) 'recherche ICE Annuaire Sociétés réelle'
    $details = Post-Json $icePath @{ice=$ice;action='details'} $client $registrationToken
    Check ($details.StatusCode -eq 200 -and (Read-Json $details).company.registration_number) 'lecture de la fiche ICE vérifiée'
    Check ((Post-Json $icePath @{ice='000000000000012';action='details'} $client $registrationToken).StatusCode -eq 409) 'ICE différent de la fiche vérifiée refusé'
    $competingClient = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $competingToken = Get-Csrf (Get-Page '/compte/inscription/' $competingClient)
    Check ((Post-Json $icePath @{ice=$ice} $competingClient $competingToken).StatusCode -eq 200) 'seconde session ayant trouvé le même établissement avant le dépôt'
    $signup = @{token=$registrationToken;ice=$ice;name='Contact audit';email=$clientEmail;password=$password;confirmation=$password;company='Tentative de substitution';enabled='1';role='admin'}
    $signupResponse = Invoke-WebRequest "$origin/compte/inscription/" -Method Post -WebSession $client -Body $signup -Headers @{'X-Requested-With'='XMLHttpRequest'} -SkipHttpErrorCheck
    Check ($signupResponse.StatusCode -eq 201) 'inscription AJAX acceptée et mise en attente'
    $duplicateLookup = Post-Json $icePath @{ice=$ice} $client $registrationToken
    $duplicateData = Read-Json $duplicateLookup
    Check ($duplicateLookup.StatusCode -eq 409 -and $duplicateData.error.Contains('existe') -and !$duplicateData.Contains('company')) 'ICE déjà associé signalé sans exposer la fiche du compte'
    $competingSignup = $signup.Clone()
    $competingSignup.token = $competingToken
    $competingSignup.email = 'other-audit-client@example.test'
    $duplicateSignup = Invoke-WebRequest "$origin/compte/inscription/" -Method Post -WebSession $competingClient -Body $competingSignup -Headers @{'X-Requested-With'='XMLHttpRequest'} -SkipHttpErrorCheck
    Check ($duplicateSignup.StatusCode -eq 409 -and (Read-Json $duplicateSignup).error.Contains('existe')) 'second dépôt avec le même ICE et un autre e-mail refusé'
    Check ((Login $client $clientEmail $password).StatusCode -eq 401) 'connexion d''un compte en attente refusée'

    Check ((Login $admin $adminEmail $password).Content.Contains('Ouvrir le back-office')) 'connexion administrateur'
    $adminPage = Get-Page '/admin/' $admin
    $adminToken = Get-Csrf $adminPage 'data-token'
    Check ($adminPage.Content.Contains('modal-fullscreen')) 'composant plein écran rendu'
    Check ((Post-Json '/admin/api/zones' @{name='Nord';code='NORD'} $admin 'invalid').StatusCode -eq 403) 'écriture sans CSRF refusée'
    $pending = Read-Json (Get-Page '/admin/api/clients?page=1&filter=pending' $admin)
    $record = $pending.items[0]
    $clientId = $record.id
    Check ($pending.page.total -eq 1 -and $record.recent -and $record.company -ne $signup.company) 'filtre des inscriptions, NEW et intégrité des données légales'
    Check ((Post-Json '/admin/api/clients' @{action='access';id=$clientId;enabled=$true}).StatusCode -eq 422) 'action d''accès incapable de contourner la validation manuelle'
    $clients = Read-Json (Get-Page '/admin/api/clients?page=1' $admin)
    Check ($clients.items[0].id -eq $clientId -and $clients.items[1].id -eq 12) 'tri des clients du plus récent au plus ancien'
    $clientInput = @{id=$clientId;name=$record.name;company=$record.company;email='change@example.test';margin='23.50';enabled=$true}
    Check ((Post-Json '/admin/api/clients' $clientInput).StatusCode -eq 422) 'changement de l''adresse professionnelle refusé même par API admin'
    $clientInput.email = $clientEmail
    $clientInput.margin = '100.01'
    Check ((Post-Json '/admin/api/clients' $clientInput).StatusCode -eq 422) 'geste commercial supérieur à 100 % refusé'
    $clientInput.margin = '23.50'
    Check ((Post-Json '/admin/api/clients' $clientInput).StatusCode -eq 200) 'validation manuelle avec geste commercial personnalisé'
    Check ((Post-Json $icePath @{ice=$ice} $competingClient $competingToken).StatusCode -eq 409) 'ICE refusé également après activation du compte'
    Check ((Read-Json (Get-Page '/admin/api/overview' $admin)).pending -eq 0) 'compteur d''inscriptions mis à jour'

    $zone = Read-Json (Post-Json '/admin/api/zones' @{name='Zone audit';code='ZA';active=$true;colour='#07536a';map_city='casablanca'})
    $zoneId = $zone.result
    Check ($zone.saved -and $zoneId) 'création de zone AJAX'
    Check ((Post-Json '/admin/api/zones' @{name='Doublon';code='za';active=$true}).StatusCode -eq 409) 'code zone unique sans distinction de casse'
    Check ((Post-Json '/admin/api/zones' @{id=$zoneId;name='Zone audit corrigée';code='ZA';active=$true}).StatusCode -eq 200) 'modification de zone AJAX'
    $zoneList = Read-Json (Invoke-WebRequest "$origin/admin/api/zones" -WebSession $admin)
    Check (($zoneList.items | Where-Object id -eq $zoneId).map_city -eq 'casablanca') 'ville repère conservée après une modification sans le champ'
    Check ((Post-Json '/admin/api/zones' @{id=$zoneId;name='Zone audit corrigée';code='ZA';active=$true;map_city='inconnue'}).StatusCode -eq 422) 'ville repère inconnue refusée'
    Check ((Post-Json '/admin/api/clients' @{action='zone';id=$clientId;zone_id=$zoneId}).StatusCode -eq 200) 'affectation AJAX'
    Check ((Read-Json (Get-Page "/admin/api/clients?page=1&zone=$zoneId" $admin)).page.total -eq 1) 'filtre de la clientèle par zone'
    Check ((Post-Json '/admin/api/zones' @{action='delete';id=$zoneId}).StatusCode -eq 422) 'suppression d''une zone utilisée refusée'
    $invalidUpload = Invoke-WebRequest "$origin/admin/api/client-image" -WebSession $admin -Method Post -Form @{id=[string]$clientId;file=(Get-Item README.md)} -Headers @{'X-CSRF-Token'=$adminToken} -SkipHttpErrorCheck
    Check ($invalidUpload.StatusCode -eq 422) 'rejet d''un faux fichier image'
    $upload = Invoke-WebRequest "$origin/admin/api/client-image" -WebSession $admin -Method Post -Form @{id=[string]$clientId;file=(Get-Item assets/images/brand-mark.png)} -Headers @{'X-CSRF-Token'=$adminToken} -SkipHttpErrorCheck
    Check ($upload.StatusCode -eq 201) 'téléversement optimisé AJAX de l''établissement'
    $image = (Read-Json (Get-Page "/admin/api/clients?page=1&zone=$zoneId" $admin)).items[0].image
    $imageResponse = Get-Page "/admin/images-clients/$image" $admin
    Check ($imageResponse.StatusCode -eq 200 -and $imageResponse.Headers['Content-Type'] -contains 'image/webp') 'consultation de l''image WebP privée'
    Check ((Post-Json '/admin/api/clients' @{action='image';id=$clientId;image=$null}).StatusCode -eq 200) 'retrait de l''image de la fiche'
    Check ((Get-Page "/admin/images-clients/$image" $admin).StatusCode -eq 404) 'image retirée devenue introuvable à son ancienne URL'

    $profile = Login $client $clientEmail $password
    $clientToken = Get-Csrf $profile 'data-commerce-token'
    Check ($profile.Content.Contains('data-profile-welcome>') -and $profile.Content.Contains('data-account-margin')) 'bienvenue et geste commercial dans le compte client'
    Check ((Get-Page '/admin/api/clients' $client).StatusCode -eq 403) 'client professionnel refusé sur les données administratives'
    Check ((Post-Json '/api/compte/coordonnees/' @{name='Contact audit';email='prohibited@example.test'} $client $clientToken).StatusCode -eq 422) 'e-mail immuable depuis l''espace client'
    Check ((Post-Json '/api/compte/coordonnees/' @{name='Contact audit';phone='INVALIDE'} $client $clientToken).StatusCode -eq 422) 'numéro de téléphone invalide refusé'
    Check ((Post-Json '/api/compte/coordonnees/' @{action='skip'} $client $clientToken).StatusCode -eq 200) 'onboarding ignoré en AJAX'
    $otherSession = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    Check ((Login $otherSession $clientEmail $password).Content.Contains('data-profile-welcome hidden')) 'onboarding conservé entre sessions'
    $contact = @{name='Contact actualisé';phone='+212 522 00 00 00';address='10 rue de test';city='Casablanca';postal='20000';country='Maroc';same_address=$true}
    $updated = Read-Json (Post-Json '/api/compte/coordonnees/' $contact $client $clientToken)
    Check ($updated.profile.contact.shipping_address -eq $contact.address -and $updated.profile.email -eq $clientEmail -and !$updated.profile.Contains('margin')) 'coordonnées AJAX et adresse de livraison recopiée'

    $category = Read-Json (Post-Json '/admin/api/universes' @{name='Univers audit';slug='audit-parent';published=$true})
    $categoryPath = $category.result
    Check ((Post-Json '/admin/api/categories' @{action='price';name='Ne doit pas créer une catégorie';published=$true}).StatusCode -eq 422) 'action hors rubrique refusée par le serveur'
    $subcategory = Read-Json (Post-Json '/admin/api/categories' @{name='Sous-catégorie audit';slug='audit-enfant';parent=$categoryPath;published=$true})
    Check ($category.saved -and $subcategory.saved -and (Get-Page $subcategory.result).StatusCode -eq 200) 'création des univers et catégories avec routes publiques'
    Check ((Post-Json '/admin/api/categories' @{path=$subcategory.result;name='Sous-catégorie audit';parent=$subcategory.result;published=$true}).StatusCode -eq 422) 'cycle de catégories refusé'
    Check ((Post-Json '/admin/api/universes' @{action='delete';path=$categoryPath}).StatusCode -eq 422) 'suppression des univers avec catégorie refusée'

    $product = Read-Json (Post-Json '/admin/api/products' @{name='Produit commercial audit';slug='audit-produit';cost='100.00';provisional_price=$true;published=$true;listed=$true;categories=@($subcategory.result);availability='available'})
    $productPath = $product.result
    Check ($product.saved -and (Get-Page $productPath).StatusCode -eq 200) 'création produit AJAX et fiche publique'
    Check (!(Get-Page $productPath $client).Content.Contains('data-professional-price')) 'tarif provisoire masqué même pour un client actif'
    Check ((Read-Json (Get-Page '/admin/api/products?page=1&q=Produit+commercial+audit&filter=provisional' $admin)).page.total -eq 1) 'filtre et recherche AJAX des prix provisoires'
    Check ((Post-Json '/admin/api/products' @{action='price';path=$productPath;cost='100.00';provisional_price=$false}).StatusCode -eq 200) 'validation et modification rapide du prix'
    $discountedPage = (Get-Page $productPath $client).Content
    Check ($discountedPage.Contains('76,50') -and $discountedPage.Contains('91,80') -and !(Get-Page $productPath).Content.Contains('data-professional-price')) 'geste commercial déduit du HT avant TVA, tarifs réservés à la session autorisée'
    $basket = Read-Json (Post-Json '/api/panier/' @{action='add';path=$productPath;quantity=2} $client $clientToken)
    Check ($basket.total -eq 15300 -and $basket.tax -eq 3060 -and $basket.lines[0].unit -eq 7650 -and $basket.reference_ttc -eq 24000 -and $basket.discount_ttc -eq 5640) 'panier en centimes, geste commercial déduit, TVA et économies exactes'
    Check ((Post-Json '/api/panier/' @{action='quote'} $client $clientToken).StatusCode -eq 422) 'panier exclusivement tarifé orienté vers la commande'
    $unpriced = Read-Json (Post-Json '/admin/api/products' @{name='Article sur devis audit';slug='audit-sur-devis';published=$true;listed=$true;categories=@();availability='request'})
    $mixed = Read-Json (Post-Json '/api/panier/' @{action='add';path=$unpriced.result;quantity=2} $client $clientToken)
    Check ($mixed.pending -and $mixed.has_order -and $mixed.count -eq 4) 'panier mixte distinguant les deux parcours'
    Check ((Post-Json '/api/panier/' @{action='order';order_revision=('0' * 64)} $client $clientToken).StatusCode -eq 422) 'révision tarifaire périmée refusée'
    $orderInput = @{action='order';order_revision=$mixed.order_revision}
    $order = Read-Json (Post-Json '/api/panier/' $orderInput $client $clientToken)
    Check ($order.order -and $order.count -eq 2 -and $order.lines[0].path -eq $unpriced.result -and (Read-Json (Post-Json '/api/panier/' $orderInput $client $clientToken)).order -eq $order.order) 'commande directe idempotente et références sur devis préservées'
    $receivedReport = Read-Json (Get-Page '/admin/api/stats?period=today' $admin)
    Check ($receivedReport.pending_orders.MAD.orders -eq 1 -and $receivedReport.pending_orders.MAD.revenue -eq 15300 -and !$receivedReport.sales.MAD) 'commande reçue distinguée dans le tableau de bord'
    $quote = Read-Json (Post-Json '/api/panier/' @{action='quote';message='Demande audit'} $client $clientToken)
    Check ($quote.quote -and $quote.count -eq 0 -and (Read-Json (Post-Json '/api/panier/' @{action='quote'} $client $clientToken)).quote -eq $quote.quote -and (Post-Json '/admin/api/quotes' @{id=$quote.quote;status='processing'}).StatusCode -eq 200) 'devis envoyé une seule fois et pris en charge en AJAX'
    $quotedRecord = (Read-Json (Get-Page '/admin/api/quotes' $admin)).items | Where-Object id -eq $quote.quote
    Check ($quotedRecord.events.processing -and $quotedRecord.status_at -gt 0) 'horodatage du statut transmis à la liste des devis'
    $orderPdf = Get-Page "/admin/export/orders/$($order.order).pdf" $admin
    Check ($orderPdf.StatusCode -eq 200 -and ([string] $orderPdf.Headers['Content-Type']).Contains('application/pdf') -and ([string] $orderPdf.Headers['Content-Disposition']).Contains("commande-$($order.order).pdf") -and (Test-PdfSignature $orderPdf)) 'export PDF sécurisé de la commande'
    $quotePdf = Get-Page "/admin/export/quotes/$($quote.quote).pdf" $admin
    Check ($quotePdf.StatusCode -eq 200 -and ([string] $quotePdf.Headers['Content-Type']).Contains('application/pdf') -and ([string] $quotePdf.Headers['Content-Disposition']).Contains("devis-$($quote.quote).pdf") -and (Test-PdfSignature $quotePdf)) 'export PDF sécurisé du devis'
    Check ((Get-Page "/admin/export/orders/$($order.order).pdf").StatusCode -eq 403) 'export PDF refusé hors session administrateur'
    Check ((Post-Json '/admin/api/orders' @{id=$order.order;status='fulfilled'}).StatusCode -eq 422) 'transition directe vers livrée refusée'
    Check ((Post-Json '/admin/api/orders' @{id=$order.order;status='confirmed'}).StatusCode -eq 200) 'confirmation de commande administrateur'
    Check ((Post-Json '/admin/api/orders' @{id=$order.order;status='preparing'}).StatusCode -eq 200) 'préparation de commande administrateur'
    Check ((Post-Json '/admin/api/orders' @{id=$order.order;status='shipped'}).StatusCode -eq 200) 'expédition de commande administrateur'
    Check ((Post-Json '/admin/api/orders' @{id=$order.order;status='fulfilled'}).StatusCode -eq 200) 'livraison de commande administrateur'
    $null = Post-Json '/api/panier/' @{action='add';path=$productPath;quantity=1} $client $clientToken
    $cancel = Read-Json (Post-Json '/api/panier/' @{action='order'} $client $clientToken)
    Check ((Post-Json '/admin/api/orders' @{id=$cancel.order;status='cancelled'}).StatusCode -eq 200) 'annulation de commande'
    $sequence = Read-Json (Get-Page '/admin/api/orders?page=1&sort=oldest' $admin)
    Check ($sequence.items[0].id -eq $order.order -and $sequence.items[1].id -eq $cancel.order) 'commandes classées de la plus ancienne à la plus récente'
    $orderSearch = [uri]::EscapeDataString("Commande n°$($order.order)")
    $foundOrder = Read-Json (Get-Page "/admin/api/orders?page=1&q=$orderSearch" $admin)
    Check ($foundOrder.items.Count -eq 1 -and $foundOrder.items[0].id -eq $order.order) 'recherche de commande par son libellé complet'
    $report = Read-Json (Get-Page "/admin/api/stats?period=today&client=$clientId&zone=$zoneId&product=$productPath&category=$($subcategory.result)" $admin)
    Check ($report.sales.MAD.totals.revenue -eq 15300 -and $report.sales.MAD.totals.quantity -eq 2 -and $report.sales.MAD.totals.orders -eq 1) 'statistiques filtrées et exclusion de l''annulation'
    Check ((Get-Page '/admin/api/stats?period=custom&from=2026-12-01&to=2026-01-01' $admin).StatusCode -eq 422) 'période de statistiques invalide'
    Check (!(Read-Json (Get-Page '/admin/api/stats?client=999999' $admin)).sales.Count) 'statistiques sans données'
    $null = Post-Json '/admin/api/products' @{action='price';path=$productPath;cost='200.00'}
    $clientInput.margin = '5.00'
    $null = Post-Json '/admin/api/clients' $clientInput
    $oldOrder = (Read-Json (Get-Page '/admin/api/orders' $admin)).items | Where-Object id -eq $order.order
    Check ($oldOrder.total -eq 15300 -and $oldOrder.tax -eq 3060 -and $oldOrder.lines[0].unit -eq 7650) 'prix et TVA historiques conservés après modification du produit et du geste commercial'
    Check ((Get-Page '/compte/' $client).Content.Contains("Commande n°$($order.order)")) 'historique de commandes dans Mon compte'
    $history = Read-Json (Get-Page "/admin/api/client-history?id=$clientId" $admin)
    Check ($history.orders.Count -eq 2 -and $history.sales.MAD.totals.revenue -eq 15300) 'historique et statistiques propres à la fiche client'

    $offer = @{id=$quote.quote;status='offered';offer_version=0;offer_units=@();offer_message='Offre de recette réservée à ce compte'}
    Check ((Post-Json '/admin/api/quotes' $offer).StatusCode -eq 422) 'offre incomplète refusée'
    $offer.offer_units = @('90.10')
    Check ((Post-Json '/admin/api/quotes' $offer).StatusCode -eq 200) 'offre chiffrée publiée dans le compte client'
    $acceptPath = "/api/compte/devis/$($quote.quote)/commande/"
    Check ((Post-Json $acceptPath @{offer_version=1} $client 'incorrect').StatusCode -eq 403) 'acceptation du devis protégée par CSRF'
    $offer.offer_version = 1
    $offer.offer_units = @('92.10')
    Check ((Post-Json '/admin/api/quotes' $offer).StatusCode -eq 200) 'révision du devis envoyée'
    Check ((Post-Json $acceptPath @{offer_version=1} $client $clientToken).StatusCode -eq 422) 'ancienne version du devis refusée'
    $strangerEmail = 'workflow-other@example.test'
    $null = Post-Json '/admin/api/clients' @{name='Autre client';company='Établissement tiers';email=$strangerEmail;password=$password;margin='0';enabled=$true}
    $stranger = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $strangerPage = Login $stranger $strangerEmail $password
    $strangerToken = Get-Csrf $strangerPage 'data-commerce-token'
    Check (!$strangerPage.Content.Contains($offer.offer_message) -and (Post-Json $acceptPath @{offer_version=2} $stranger $strangerToken).StatusCode -eq 422) 'offre privée et conversion impossible pour un autre client'
    $incomplete = $contact.Clone()
    $incomplete.address = ''
    $null = Post-Json '/api/compte/coordonnees/' $incomplete $client $clientToken
    Check ((Post-Json $acceptPath @{offer_version=2} $client $clientToken).StatusCode -eq 422 -and (Read-Json (Get-Page '/admin/api/quotes' $admin)).items[0].status -eq 'offered') 'conversion sans adresse refusée, offre conservée'
    $null = Post-Json '/api/compte/coordonnees/' $contact $client $clientToken
    $null = Post-Json '/admin/api/settings' @{group='Paramètres commerciaux';values=@{tax_rate='19'}}
    $converted = Read-Json (Post-Json $acceptPath @{offer_version=2} $client $clientToken)
    $convertedOrder = (Read-Json (Get-Page '/admin/api/orders' $admin)).items | Where-Object id -eq $converted.order
    Check ($converted.order -and $convertedOrder.quote_id -eq $quote.quote -and $convertedOrder.total -eq 18420 -and $convertedOrder.tax -eq 3684 -and $convertedOrder.tax_rate -eq 2000) 'commande liée au devis, TVA et prix convenus conservés'
    Check ((Read-Json (Post-Json $acceptPath @{offer_version=2} $client $clientToken)).order -eq $converted.order -and (Post-Json '/admin/api/quotes' $offer).StatusCode -eq 422) 'conversion idempotente et devis accepté verrouillé'

    $settings = @{group='Paramètres commerciaux';values=@{prices_visible='0';orders_enabled='1';quotes_enabled='1';tax_rate='20'}}
    Check ((Post-Json '/admin/api/settings' $settings).StatusCode -eq 200) 'réglage AJAX de confidentialité tarifaire'
    $hiddenBasket = Read-Json (Post-Json '/api/panier/' @{action='add';path=$productPath;quantity=1} $client $clientToken)
    Check (!(Get-Page $productPath $client).Content.Contains('data-professional-price') -and $null -eq $hiddenBasket.lines[0].unit -and $hiddenBasket.pending) 'prix masqué en HTML et dans les réponses AJAX'
    Check ((Post-Json '/api/panier/' @{action='order'} $client $clientToken).StatusCode -eq 422) 'commande bloquée lorsque les tarifs sont masqués'
    $settings.values.prices_visible = '1'
    $null = Post-Json '/admin/api/settings' $settings
    $estimate = Read-Json (Post-Json '/admin/api/products' @{action='estimate'})
    $unchangedPrice = (Read-Json (Get-Page '/admin/api/products?page=1&q=audit-produit' $admin)).items[0]
    Check ($estimate.result -gt 0 -and $unchangedPrice.cost_cents -eq 20000 -and !$unchangedPrice.provisional_price) 'génération interne des prix manquants sans écraser un prix validé'
    Check ((Post-Json '/admin/api/categories' @{action='delete';path=$subcategory.result}).StatusCode -eq 422) 'catégorie avec produit conservée'
    Check ((Post-Json '/admin/api/products' @{action='delete';path=$productPath}).StatusCode -eq 200 -and (Get-Page $productPath).StatusCode -eq 404) 'suppression AJAX du produit et sauvegarde du snapshot historique'
    Check ((Post-Json '/admin/api/categories' @{action='delete';path=$subcategory.result}).StatusCode -eq 200 -and (Post-Json '/admin/api/universes' @{action='delete';path=$categoryPath}).StatusCode -eq 200) 'suppression des catégories et univers orphelins en AJAX'

    $newPassword = [guid]::NewGuid().ToString('N')
    Check ((Post-Json '/admin/api/clients' @{action='password';id=$clientId;password=$newPassword;confirmation='incorrect'}).StatusCode -eq 422) 'confirmation de mot de passe obligatoire'
    Check ((Post-Json '/admin/api/clients' @{action='password';id=$clientId;password=$newPassword;confirmation=$newPassword}).StatusCode -eq 200) 'mot de passe réinitialisé'
    Check ((Post-Json '/api/compte/coordonnees/' $contact $client $clientToken).StatusCode -eq 403) 'session antérieure révoquée'
    Check ((Login $client $clientEmail $password).StatusCode -eq 401 -and (Login $client $clientEmail $newPassword).StatusCode -eq 200) 'ancien mot de passe refusé, nouveau accepté'
    Check ((Post-Json '/admin/api/clients' @{action='zone';id=$clientId;zone_id=$null}).StatusCode -eq 200 -and (Post-Json '/admin/api/zones' @{action='delete';id=$zoneId}).StatusCode -eq 200) 'retrait de l''affectation puis suppression autorisée'
    Check ((Post-Json '/admin/api/clients' @{action='archive';id=$clientId}).StatusCode -eq 200 -and (Login $client $clientEmail $newPassword).StatusCode -eq 401) 'archive et révocation de l''accès'
    Check ((Post-Json '/admin/api/clients' @{action='restore';id=$clientId}).StatusCode -eq 200) 'restauration de la fiche sans réactivation implicite'
    Check ((Post-Json '/admin/api/clients' @{action='access';id=$clientId;enabled=$true}).StatusCode -eq 200) 'réactivation AJAX distincte de la restauration'
    $activity = Get-Page '/admin/api/activity' $admin
    Check ($activity.Content.Contains('"operation":"password"') -and !$activity.Content.Contains($newPassword)) 'journal tracé, aucun mot de passe retourné'

    $editorAccount = Read-Json (Post-Json '/admin/api/admins' @{name='Admin supplémentaire';email='second-admin@example.test';password=$password;access_profile='editorial'})
    Check ($editorAccount.result -and (Read-Json (Get-Page '/admin/api/admins' $admin)).items.Count -eq 2) 'création et lecture AJAX des administrateurs'
    $restricted = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $null = Login $restricted 'second-admin@example.test' $password
    $restrictedPage = Get-Page '/admin/' $restricted
    $restrictedToken = Get-Csrf $restrictedPage 'data-token'
    Check ($restrictedPage.Content.Contains('data-section="pages"') -and !$restrictedPage.Content.Contains('data-section="clients"')) 'sidebar limitée au profil éditorial'
    Check ((Get-Page '/admin/api/documents' $restricted).StatusCode -eq 200 -and (Get-Page '/admin/api/clients' $restricted).StatusCode -eq 403) 'permissions de lecture vérifiées par profil'
    Check ((Get-Page '/admin/api/stats' $restricted).StatusCode -eq 403) 'statistiques commerciales réservées aux profils autorisés'
    Check ((Post-Json '/admin/api/zones' @{name='Écriture interdite';code='X';active=$true} $restricted $restrictedToken).StatusCode -eq 403) 'permissions indépendantes du jeton CSRF'
    Check ((Post-Json '/admin/api/admins' @{id=$editorAccount.result;name='Admin suspendu';enabled=$false;access_profile='editorial'}).StatusCode -eq 200) 'désactivation administrative possible'
    Check ((Login ([Microsoft.PowerShell.Commands.WebRequestSession]::new()) 'second-admin@example.test' $password).StatusCode -eq 401) 'administrateur désactivé refusé'

    foreach ($module in @('documents','pages','brands')) {
        $editorial = Read-Json (Post-Json "/admin/api/$module" @{name="Contenu audit $module";slug="audit-$module";published=$true;kind='news';date='2026-11-27';description='Contenu éditorial'})
        Check ($editorial.result -and (Get-Page $editorial.result).Content.Contains('Contenu éditorial')) "création AJAX et publication $module"
        $changed = Post-Json "/admin/api/$module" @{path=$editorial.result;name="Contenu modifié $module";published=$true;kind='news';date='2026-11-27';description='Texte révisé'}
        Check ($changed.StatusCode -eq 200 -and (Get-Page $editorial.result).Content.Contains('Texte révisé')) "modification AJAX $module"
        Check ((Post-Json "/admin/api/$module" @{action='delete';path=$editorial.result}).StatusCode -eq 200 -and (Get-Page $editorial.result).StatusCode -eq 404) "suppression AJAX et retrait public $module"
    }
    $publicUpload = Invoke-WebRequest "$origin/admin/api/media" -WebSession $admin -Method Post -Form @{file=(Get-Item assets/images/brand-mark.png)} -Headers @{'X-CSRF-Token'=$adminToken} -SkipHttpErrorCheck
    $publicMedia = (Read-Json $publicUpload).item.path
    Check ($publicUpload.StatusCode -eq 201 -and (Get-Page $publicMedia).StatusCode -eq 200) 'import AJAX et URL publique du média'
    Check ((Post-Json '/admin/api/media' @{path=$publicMedia;name='Image renommée'}).StatusCode -eq 200 -and ((Read-Json (Get-Page '/admin/api/media' $admin)).items[0].name -eq 'Image renommée')) 'renommage AJAX du média'
    Check ((Post-Json '/admin/api/settings' @{group='Identité visuelle';values=@{logo=$publicMedia}}).StatusCode -eq 200) 'logo média configurable'
    Check ((Post-Json '/admin/api/media' @{action='delete';path=$publicMedia}).StatusCode -eq 422) 'suppression refusée pour un média référencé'
    $null = Post-Json '/admin/api/settings' @{group='Identité visuelle';values=@{logo='images/logo-relais-medical.png'}}
    Check ((Post-Json '/admin/api/media' @{action='delete';path=$publicMedia}).StatusCode -eq 200 -and (Get-Page $publicMedia).StatusCode -eq 404) 'suppression AJAX d''un média inutilisé'

    $configuration = Read-Json (Get-Page '/admin/api/settings' $admin)
    foreach ($group in $configuration.groups.Keys) {
        $values = @{}
        foreach ($field in $configuration.groups[$group].Keys) { $values[$field] = $configuration.values[$field] }
        Check ((Post-Json '/admin/api/settings' @{group=$group;values=$values}).StatusCode -eq 200) "validation et persistance des réglages $group"
    }
    Check ((Post-Json '/admin/api/settings' @{group='Accueil';values=@{hero_catalog_link='javascript:alert(1)'}}).StatusCode -eq 422) 'URL de configuration invalide refusée'
    Check ((Post-Json '/admin/api/settings' @{group='Comptes professionnels';values=@{registration_open='0'}}).StatusCode -eq 200 -and !(Get-Page '/compte/').Content.Contains('Créer un compte professionnel')) 'fermeture effective des inscriptions'

    $site = Get-Content 'config/site-content.json' -Raw | ConvertFrom-Json -AsHashtable
    $routes = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($route in @('/','/compte/','/boutique/','/nos-specialites/','/a-propos/','/realisations/','/actualites/','/service-apres-vente/','/contact/') + @($site.products.Keys) + @($site.categories.Keys) + @($site.documents.Keys)) {
        $null = $routes.Add($route)
    }
    $resources = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $broken = [Collections.Generic.List[string]]::new()
    foreach ($route in $routes) {
        $page = Get-Page $route
        if ($page.StatusCode -ne 200) { $broken.Add("$($page.StatusCode) $route"); continue }
        foreach ($item in [regex]::Matches($page.Content, '\b(?:src|poster|href|data-src)="(/(?:assets|medias)/[^"#]+)"')) {
            $null = $resources.Add([Net.WebUtility]::HtmlDecode($item.Groups[1].Value))
        }
    }
    foreach ($resource in $resources) {
        $result = Invoke-WebRequest "$origin$resource" -Method Head -WebSession $guest -SkipHttpErrorCheck -TimeoutSec 12
        if ($result.StatusCode -ne 200) { $broken.Add("$($result.StatusCode) $resource") }
    }
    Check ($broken.Count -eq 0) "$($routes.Count) routes et $($resources.Count) ressources locales vérifiées $($broken -join ', ')"

    php -d xdebug.mode=off bin/console relais:commerce:migrate
    if ($LASTEXITCODE) { throw 'Contrôle d''intégrité en échec.' }
    Write-Host "$checks contrôles HTTP en production, plus migration historique et intégrité SQLite."
} finally {
    if ($server -and !$server.HasExited) { Stop-Process -Id $server.Id; $server.WaitForExit() }
    $env:RELAIS_COMMERCE_DB = $previousDb
    $env:RELAIS_MEDIA_DIR = $previousMedia
    $env:APP_ENV = $previousEnv
    $env:APP_SECRET = $previousSecret
    $env:APP_DEBUG = $previousDebug
    $env:APP_RUNTIME_OPTIONS = $previousRuntimeOptions
    $env:RELAIS_AUDIT_PASSWORD = $previousPassword
    Write-Host "Base et journal de test $stem.*"
}
