import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const run = path.join(project, 'var', 'browser-audit-' + randomBytes(6).toString('hex'));
mkdirSync(run);
const browserPath = process.env.RELAIS_TEST_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const password = randomBytes(20).toString('hex');
const env = {
    ...process.env,
    APP_ENV: 'prod',
    APP_DEBUG: '0',
    APP_SECRET: randomBytes(32).toString('hex'),
    RELAIS_COMMERCE_DB: path.join(run, 'audit.sqlite'),
    RELAIS_MEDIA_DIR: path.join(run, 'media'),
    RELAIS_AUDIT_PASSWORD: password,
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (test, description) => {
    for (let attempt = 0; attempt < 80; attempt++) {
        const result = await test();
        if (result) return result;
        await sleep(100);
    }
    throw new Error('Délai dépassé : ' + description);
};
const check = (ok, name) => {
    assert.ok(ok, name);
    process.stdout.write('OK ' + name + '\n');
};

const fixtures = String.raw`<?php
require 'vendor/autoload.php';
$store = new App\Commerce\Store(getcwd());
$accounts = new App\Commerce\Accounts($store);
$password = getenv('RELAIS_AUDIT_PASSWORD');
$accounts->addAdmin('ui-admin@example.test', 'Admin de test', $password);
$accounts->registerClient(['ice'=>'000000000000017', 'name'=>'Camille Test', 'email'=>'ui-client@example.test', 'password'=>$password, 'confirmation'=>$password],
    ['company'=>'Établissement fictif', 'legal_form'=>'SARL', 'address'=>'Rue de test', 'city'=>'Casablanca', 'registration_number'=>'900001',
        'activity'=>'Distribution de matériel médical et assistance technique auprès des établissements de santé.', 'company_status'=>'En activité']);
$accounts->saveClient(['name'=>'Camille Test', 'company'=>'Établissement fictif', 'email'=>'ui-client@example.test', 'margin'=>'25', 'enabled'=>true], 2);
$accounts->registerClient(['ice'=>'000000000000018', 'name'=>'Contact en attente', 'email'=>'waiting-ui@example.test', 'password'=>$password, 'confirmation'=>$password],
    ['company'=>'Établissement à vérifier', 'city'=>'Rabat', 'registration_number'=>'900002']);
$accounts->saveClient(['name'=>'Autre compte', 'company'=>'Autre établissement', 'email'=>'another-ui@example.test', 'password'=>$password, 'margin'=>'91.15', 'enabled'=>true], null);
$monitorPath = '/produit/modular-patient-monitor-2/';
$catalog = json_decode(file_get_contents('config/site-content.json'), true, flags: JSON_THROW_ON_ERROR);
$brandPath = '/marques/fabricant-recette/';
$logo = ['src'=>'images/brand-mark.png', 'alt'=>'Fabricant de recette'];
$store->save('brands', $brandPath, ['path'=>$brandPath, 'name'=>'Fabricant de recette', 'published'=>true, 'kind'=>'brands', 'image'=>$logo, 'gallery'=>[$logo]]);
$store->save('products', $monitorPath, array_replace($catalog['products'][$monitorPath], ['cost_cents'=>45000, 'discount_bps'=>0, 'provisional_price'=>false]));
$relatedProduct = '/produit/appareil-danesthesie-ax-500/';
$store->save('products', $relatedProduct, array_replace($catalog['products'][$relatedProduct], ['brand'=>$brandPath]));
$quoteProduct = '/produit/dermatomes/';
$store->save('products', $quoteProduct, array_replace($catalog['products'][$quoteProduct], ['cost_cents'=>null, 'discount_bps'=>0]));
$store->query('INSERT INTO quote(token, account_id, created, value) VALUES (?,?,?,?)', ['browser-quote', 2, gmdate(DATE_ATOM), json_encode([
    'company'=>'Établissement fictif','email'=>'ui-client@example.test','total'=>17500,'currency'=>'MAD','message'=>'Devis du client connecté','lines'=>[],
], JSON_THROW_ON_ERROR)]);
$store->query('INSERT INTO quote(token, account_id, created, value) VALUES (?,?,?,?)', ['browser-other-quote', 4, gmdate(DATE_ATOM), json_encode([
    'company'=>'Autre établissement','email'=>'another-ui@example.test','total'=>20000,'currency'=>'MAD','message'=>'Devis de l’autre compte','lines'=>[],
], JSON_THROW_ON_ERROR)]);
$store->query('INSERT INTO sales_order(token, account_id, status, created_at, currency, total, tax, snapshot) VALUES (?,?,?,?,?,?,?,?)',
    ['browser-sample', 2, 'confirmed', time(), 'MAD', 35000, 7000, json_encode([
        'company'=>'Établissement fictif', 'name'=>'Camille Test', 'email'=>'ui-client@example.test', 'contact'=>[],
        'lines'=>[['name'=>'Lit de démonstration', 'path'=>'/produit/lit-audit/', 'unit'=>17500, 'quantity'=>2]],
    ], JSON_THROW_ON_ERROR)]);
`;
const setup = spawnSync('php', ['-d', 'xdebug.mode=off'], { cwd: project, env, input: fixtures, encoding: 'utf8' });
assert.equal(setup.status, 0, setup.stdout + setup.stderr);

const listener = net.createServer();
await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const origin = 'http://127.0.0.1:' + port;
const serverLog = openSync(path.join(run, 'server.log'), 'a');
const server = spawn('php', [
    '-d', 'xdebug.mode=off', '-d', 'variables_order=EGPCS', '-d', 'upload_max_filesize=36M', '-d', 'post_max_size=38M',
    '-S', '127.0.0.1:' + port, '-t', 'public',
], { cwd: project, env, windowsHide: true, stdio: ['ignore','ignore',serverLog] });
const browserLog = openSync(path.join(run, 'chrome.log'), 'a');
let browser;
let socket;

try {
    await waitFor(() => fetch(origin).then((res) => res.ok).catch(() => false), 'serveur PHP');
    const profile = path.join(run, 'chrome-profile');
    browser = spawn(browserPath, [
        '--headless=new', '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
        '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
    ], { windowsHide: true, stdio: ['ignore', 'ignore', browserLog] });
    const portFile = path.join(profile, 'DevToolsActivePort');
    await waitFor(() => existsSync(portFile), 'Chrome DevTools');
    const debugPort = readFileSync(portFile, 'utf8').split('\n')[0].trim();
    const targets = await fetch('http://127.0.0.1:' + debugPort + '/json/list').then((res) => res.json());
    socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true });
        socket.addEventListener('error', reject, { once: true });
    });
    const pending = new Map();
    const failures = [];
    let id = 0;
    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data);
        if (message.id) {
            const task = pending.get(message.id);
            if (!task) return;
            pending.delete(message.id);
            if (message.error) task.reject(new Error(message.error.message));
            else task.resolve(message.result);
        } else if (message.method === 'Runtime.exceptionThrown') {
            failures.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
        } else if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
            failures.push('HTTP ' + message.params.response.status + ' ' + message.params.response.url);
        }
    });
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
        const request = ++id;
        pending.set(request, { resolve, reject });
        socket.send(JSON.stringify({ id: request, method, params }));
    });
    await cdp('Runtime.enable');
    await cdp('DOM.enable');
    await cdp('Network.enable');
    await cdp('Page.enable');
    const evaluate = async (expression) => {
        const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
    };
    const q = (selector) => 'document.querySelector(' + JSON.stringify(selector) + ')';
    const exists = (selector) => evaluate('Boolean(' + q(selector) + ')');
    const click = async (selector) => {
        await waitFor(() => evaluate('Boolean(' + q(selector) + ' && !' + q(selector) + '.disabled)'), selector);
        await evaluate(q(selector) + '.click()');
    };
    const hover = async (selector) => {
        const point = await evaluate(`(() => {
            const element = ${q(selector)};
            element.scrollIntoView({ block: 'center' });
            const bounds = element.getBoundingClientRect();
            return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
        })()`);
        await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    };
    const fill = async (selector, value) => {
        const element = q(selector);
        await evaluate(element + '.value=' + JSON.stringify(value) + ';' + element + '.dispatchEvent(new Event("input", {bubbles:true}));' + element + '.dispatchEvent(new Event("change", {bubbles:true}));');
    };
    const page = async (url, selector) => {
        await cdp('Page.navigate', { url: origin + url });
        await waitFor(() => exists(selector), url);
    };
    const section = async (name) => {
        await click('[data-section="' + name + '"]');
        await waitFor(() => evaluate('location.hash==="#' + name + '" && ' + q('[data-admin-content]') + '.getAttribute("aria-busy")==="false"'), name);
    };
    const switchAccount = async (email) => {
        await page('/compte/', 'form[action="/compte/deconnexion/"]');
        await click('form[action="/compte/deconnexion/"] button');
        await waitFor(() => exists('.account-form [name=email]'), 'écran de connexion');
        await fill('.account-form [name=email]', email);
        await fill('.account-form [name=password]', password);
        await click('.account-form [type=submit]');
        await waitFor(() => exists('form[action="/compte/deconnexion/"]'), 'connexion du compte de recette');
    };
    const capture = async (name) => {
        const screenshot = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
        writeFileSync(path.join(run, name + '.png'), Buffer.from(screenshot.data, 'base64'));
    };
    const attach = async (selector, files) => {
        const { root } = await cdp('DOM.getDocument');
        const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector });
        assert.ok(nodeId, selector);
        await cdp('DOM.setFileInputFiles', { nodeId, files });
    };
    const viewport = (width, height, mobile = false) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await viewport(1440, 920);

    await page('/compte/?retour=/admin/', '.account-form [name=email]');
    await fill('.account-form [name=email]', 'ui-admin@example.test');
    await fill('.account-form [name=password]', password);
    await click('.account-form [type=submit]');
    await waitFor(() => exists('[data-admin-content] .admin-overview'), 'connexion admin et tableau de bord');
    check(await exists('[data-pending-count]:not([hidden])'), 'compteur AJAX des demandes en attente');

    await section('clients');
    await fill('[data-admin-search]', 'Camille');
    await waitFor(() => evaluate(q('[data-pagination]') + '.textContent.includes("1 résultat")'), 'recherche clients AJAX');
    const clientRow = '.admin-client-table [data-client-record]';
    const editClient = clientRow + ' [data-mode=edit]';
    const openClientActions = () => click(clientRow + ' [popovertarget]');
    check(await evaluate(`Boolean(${q(editClient)}?.offsetWidth) && ${q(editClient)}.getAttribute("aria-label")==="Modifier la fiche"`), 'modification du client accessible directement depuis le tableau');
    await click(editClient);
    await fill('dialog [name=company]', 'Établissement modifié dans Chrome');
    await click('[data-editor-save]');
    await waitFor(() => evaluate(q(clientRow) + '?.textContent.includes("Établissement modifié dans Chrome")'), 'modifications du client enregistrées');
    await click(editClient);
    check(await evaluate(q('dialog [name=company]') + '.value==="Établissement modifié dans Chrome"'), 'modification client conservée après réouverture');
    await click('dialog footer [data-editor-close]');
    await waitFor(async () => !(await exists('dialog[open]')), 'fermeture de la fiche modifiée');
    await openClientActions();
    await click('.admin-action-menu:popover-open [data-mode=view]');
    await waitFor(() => exists('dialog[open] [name=company]'), 'ouverture de la fiche en consultation');
    const modalMetrics = () => evaluate('(() => {const box=document.querySelector("dialog").getBoundingClientRect(); return {x:box.x,y:box.y,width:box.width,height:box.height,viewportWidth:innerWidth,viewportHeight:innerHeight, scrollWidth:document.documentElement.scrollWidth};})()');
    for (const [width, height, name, mobile] of [[1440,920,'desktop',false],[820,1000,'tablette',true],[390,844,'mobile',true]]) {
        await viewport(width, height, mobile);
        await sleep(130);
        const metrics = await modalMetrics();
        check(metrics.x === 0 && metrics.y === 0 && metrics.width === metrics.viewportWidth && metrics.height === metrics.viewportHeight && metrics.scrollWidth === metrics.viewportWidth, 'fiche client plein écran sans débordement ' + name + ' ' + JSON.stringify(metrics));
        await capture('client-' + name);
    }
    await viewport(1440, 920);
    check(await evaluate('document.querySelector("dialog [name=email]").readOnly && document.querySelector("dialog [data-editor-save]").hidden'), 'consultation et adresse professionnelle en lecture seule');
    await click('dialog footer [data-editor-close]');

    for (const name of ['edit','password','zone','photo','archive','access','history']) {
        const direct = ['edit', 'password'].includes(name);
        if (!direct) await openClientActions();
        await click((direct ? clientRow : '.admin-action-menu:popover-open') + ' [data-mode="' + name + '"]');
        const metrics = await modalMetrics();
        check(metrics.width === 1440 && metrics.height === 920, 'modale client ' + name);
        if (name === 'password') {
            await click('[data-password-generate]');
            await click('[data-password-show]');
            check(await evaluate('document.querySelector("[data-password-strength]").value===4 && document.querySelector("dialog [name=password]").type==="text"'), 'génération et affichage du mot de passe');
        }
        if (name === 'edit') {
            await fill('dialog [name=name]', 'Modification à abandonner');
            await click('dialog footer [data-editor-close]');
            check(await exists('dialog[open]'), 'protection des modifications non enregistrées');
        }
        if (name === 'history') {
            await waitFor(() => evaluate(q('[data-client-history]') + '.textContent.includes("Commande n°1")'), 'historique en modale');
        }
        while (await exists('dialog[open]')) await click('dialog footer [data-editor-close]');
    }
    await section('zones');
    await click('[data-admin-create]');
    await fill('dialog [name=name]', 'Zone interface');
    await fill('dialog [name=code]', 'UI');
    await click('[data-editor-save]');
    await waitFor(() => exists('[data-records] [data-record-card]'), 'zone créée depuis la modale');
    check(await evaluate(q('[data-records]') + '.textContent.includes("Zone interface")'), 'création et actualisation AJAX de la zone');
    await click('[data-mode=edit]');
    await click('dialog [data-delete]');
    await click('dialog [data-delete]');
    await waitFor(() => exists('[data-records] .admin-empty'), 'suppression et état vide');
    check(true, 'confirmation de suppression et état vide');

    await section('products');
    await click('[data-page="1"]');
    await waitFor(() => evaluate(q('[data-pagination]') + '.textContent.includes("2 /")'), 'page suivante');
    await click('[data-mode=price]');
    check(await exists('dialog [name=cost]'), 'pagination AJAX et modale de prix rapide');
    await click('dialog footer [data-editor-close]');
    const pdf = path.join(run, 'fiche-technique-test.pdf');
    writeFileSync(pdf, '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
    await click('[data-admin-create]');
    await fill('dialog [name=name]', 'Article médias audit');
    await fill('dialog [name=cost]', '480');
    await fill('dialog [name=discount]', '10');
    await click('dialog [name=provisional_price]');
    await evaluate('document.querySelector("[data-article-media=images]").scrollIntoView({block:"start"})');
    await attach('[data-article-upload=images]', [
        path.join(project, 'assets', 'images', 'brand-mark.png'),
        path.join(project, 'assets', 'images', 'bed-assembled.webp'),
    ]);
    await waitFor(() => evaluate('document.querySelectorAll("[data-image-tile] img").length===2 && Array.from(document.querySelectorAll("[data-image-tile] img")).every((img)=>img.complete && img.naturalWidth>0)'), 'vignettes des deux images importées');
    await click('[data-media-action=primary]');
    check(await evaluate('document.querySelector("[data-image-tile]").textContent.includes("bed-assembled.webp")'), 'choix de la vignette principale');
    await attach('[data-article-upload=files]', [pdf]);
    await waitFor(() => exists('[data-file-tile][data-file-type=PDF]'), 'fichier PDF importé');
    check(await evaluate('document.querySelector("[data-file-tile]").innerText.includes("PDF") && /\\d+ o/.test(document.querySelector("[data-file-tile]").innerText) && Boolean(document.querySelector("[data-file-tile] svg"))'), 'icône, format et taille du fichier dans l’article');
    await attach('[data-article-upload=files]', [path.join(project, 'assets', 'videos', 'homepage-video.mp4')]);
    await waitFor(() => exists('[data-file-tile][data-file-type=MP4]'), 'fichier MP4 importé');
    check(await evaluate('document.querySelector("[data-file-type=MP4]").innerText.includes("Mo") && document.querySelector("[data-file-type=MP4] use").getAttribute("href")==="#i-play"'), 'icône vidéo et taille du MP4');
    await fill('[data-file-label]', 'Fiche technique vérifiée');
    await click('[data-editor-save]');
    await waitFor(() => evaluate('!document.querySelector("dialog").open'), 'association des médias enregistrée');
    await waitFor(() => exists('[data-admin-content][aria-busy=false] [data-admin-search]'), 'liste des articles rechargée');
    await fill('[data-admin-search]', 'Article médias audit');
    await waitFor(() => evaluate(q('[data-records]') + '.textContent.includes("Article médias audit")'), 'article retrouvé');
    await click('[data-mode=edit]');
    const promotedProduct = await evaluate(q('dialog [name=public_path]') + '.value');
    check(await evaluate('document.querySelectorAll("[data-image-tile]").length===2 && document.querySelector("[data-file-label]").value==="Fiche technique vérifiée" && Boolean(document.querySelector("[data-file-type=MP4]"))'), 'vignettes, vidéo et document restaurés après réouverture');
    check(await evaluate(q('dialog [name=discount]') + '.value==="10"'), 'remise enregistrée dans la fiche article');
    await evaluate('document.querySelector("[data-article-media=images]").scrollIntoView({block:"start"})');
    check(await evaluate('Math.abs(document.querySelector("dialog header").getBoundingClientRect().top)<1 && Math.abs(document.querySelector("dialog footer").getBoundingClientRect().bottom-innerHeight)<1'), 'en-tête et pied de modale visibles pendant le défilement interne');
    await capture('galerie-article');
    await click('[data-media-action=file]');
    await click('[data-editor-save]');
    await waitFor(() => evaluate('!document.querySelector("dialog").open'), 'retrait du document enregistré');
    await click('[data-mode=price]');
    check(await evaluate(q('dialog [name=discount]') + '.value==="10"'), 'remise affichée dans l’édition rapide');
    await fill('dialog [name=discount]', '0');
    await click('[data-editor-save]');
    await waitFor(() => evaluate('!document.querySelector("dialog").open'), 'suppression de la remise');
    const showProduct = async () => {
        await page(promotedProduct, '.shop-product-summary');
        await waitFor(() => evaluate('location.pathname===' + JSON.stringify(promotedProduct) + ' && Boolean(document.querySelector(".shop-product-summary"))'), 'fiche produit test');
    };
    const monitorQuery = 'Moniteur Multiparamétrique Modulaire, K22/K18/K15/K12';
    await showProduct();
    check(await evaluate('document.querySelector(".shop-price").textContent.includes("480,00") && document.querySelector(".shop-price-ttc").textContent.includes("576,00") && !document.querySelector(".shop-price-references")'), 'fiche sans marge ni remise avec tarifs HT et TTC');
    await page('/admin/#products', '[data-admin-search]');
    await fill('[data-admin-search]', monitorQuery);
    await waitFor(() => evaluate(q('[data-record-card]') + '?.textContent.includes("K22/K18/K15/K12")'), 'moniteur retrouvé dans le back-office');
    const adminLogo = '[data-record-card] [data-product-brand]';
    check(!(await exists(adminLogo)), 'carte administrative sans logo avant association');
    await click('[data-record-card] [data-mode=edit]');
    await fill('dialog [name=brand]', '/marques/fabricant-recette/');
    await click('[data-editor-save]');
    await waitFor(() => evaluate('!document.querySelector("dialog").open'), 'association de la marque enregistrée en AJAX');
    await waitFor(() => evaluate(q(adminLogo + ' img') + '?.naturalWidth > 0'), 'logo chargé sur la carte produit du back-office');
    await hover(adminLogo);
    check(await evaluate(`getComputedStyle(${q(adminLogo + ' .product-brand-tooltip')}).visibility === "visible"`), 'nom au survol de la carte administrative');
    await fill('[data-admin-search]', 'Article médias audit');
    await waitFor(() => evaluate(q('[data-records]') + '.textContent.includes("Article médias audit")'), 'article promotionnel retrouvé');
    await click('[data-mode=price]');
    await fill('dialog [name=discount]', '101');
    check(await evaluate(q('dialog [name=discount]') + '.validity.rangeOverflow'), 'remise supérieure à 100 refusée par le formulaire');
    await fill('dialog [name=discount]', '10');
    await click('[data-editor-save]');
    await waitFor(() => evaluate('!document.querySelector("dialog").open'), 'remise appliquée depuis l’édition rapide');
    await section('overview');
    await waitFor(() => evaluate('Boolean(window.Chart?.getChart(document.querySelector("[data-sales-chart]")))'), 'graphique Chart.js');
    check(!(await exists('[data-section="stats"]')), 'tableau de bord unique dans le menu');
    check(await evaluate(`['day', 'month'].every((grain) => {
        const chart = window.Chart.getChart(document.querySelector('[data-sales-chart][data-grain=' + grain + ']'));
        return chart && chart.data.datasets[0].data.reduce((sum, value) => sum + value, 0) === 350;
    })`), 'graphiques quotidien et mensuel alimentés par les ventes');
    check(await evaluate('window.Chart.getChart(document.querySelector("[data-category-chart]")).data.datasets[0].data[0]===35000'), 'graphique de répartition alimenté par les ventes');
    check(await exists('.admin-dashboard-leaders li'), 'classement des ventes alimenté par les lignes de commande');
    await capture('tableau-de-bord-statistique');
    await fill('[data-stats-form] [name=period]', 'today');
    await waitFor(() => evaluate(q('[data-stats-status]') + '.textContent === "Indicateurs mis à jour."'), 'mise à jour AJAX automatique des ventes');
    await section('orders');
    await page('/admin/#stats', '[data-stats-form]');
    check(await evaluate('location.hash==="#overview" && document.querySelector("[data-stats-form] [name=period]").value==="today"'), 'ancien lien Statistiques et filtres préservés');
    await click('[data-stats-form] summary');
    await click('[data-stats-form] [type=reset]');
    await waitFor(() => evaluate(q('[data-stats-status]') + '.textContent === "Indicateurs mis à jour."'), 'réinitialisation des filtres');
    check(await evaluate(q('[data-stats-form] [name=period]') + '.value === ""'), 'retour à toutes les dates');

    for (const name of ['pending','orders','quotes','categories','brands','media','pages','documents','site-content','partners','admins','activity','settings']) {
        await section(name);
        check(!(await exists('[data-retry]')), 'interface ' + name);
    }
    await click('[data-settings-group="Paramètres commerciaux"]');
    check(await exists('dialog[open] [name="prices_visible"][role=switch]'), 'paramètres commerciaux en plein écran et interrupteur des prix');
    await fill('dialog [name=tax_rate]', '17.5');
    await click('[data-editor-save]');
    await waitFor(() => evaluate('!document.querySelector("dialog").open'), 'enregistrement AJAX des paramètres');
    const savedTaxRate = "document.querySelector('[data-settings-group=\"Paramètres commerciaux\"]')?.closest('.admin-setting-card').textContent.includes('TVA enregistrée à 17,5')";
    await waitFor(() => evaluate(savedTaxRate), 'taux enregistré affiché après sauvegarde');
    await page('/admin/#settings', '[data-settings-group="Paramètres commerciaux"]');
    check(await evaluate(savedTaxRate), 'taux de TVA conservé au rechargement');

    await page('/compte/', 'form[action="/compte/deconnexion/"]');
    await click('form[action="/compte/deconnexion/"] button');
    await waitFor(() => exists('.account-form [name=email]'), 'déconnexion');
    await showProduct();
    check(!(await exists('[data-professional-price], .shop-discount')) && await evaluate(q('.shop-price-message') + '.textContent.includes("professionnels connectés")'), 'prix initial et promotion masqués aux visiteurs');
    await page('/produit/modular-patient-monitor-2/', '[data-product-brand]');
    await waitFor(() => evaluate(q('[data-product-brand] img') + '?.naturalWidth > 0'), 'logo de la marque chargé sur la fiche publique');
    const productTooltip = q('[data-product-brand] .product-brand-tooltip');
    check(await evaluate(`getComputedStyle(${productTooltip}).visibility === "hidden" && ${q('[data-product-brand]')}.getAttribute("href") === "/marques/fabricant-recette/"`), 'logo seul et lien de la marque associée');
    await hover('[data-product-brand]');
    check(await evaluate(`getComputedStyle(${productTooltip}).visibility === "visible" && ${productTooltip}.textContent === "Fabricant de recette"`), 'infobulle sur la fiche produit');
    const relatedLogo = '.shop-related a[href="/produit/appareil-danesthesie-ax-500/"] [data-product-brand]';
    await waitFor(() => exists(relatedLogo), 'carte du produit associé avec logo');
    await hover(relatedLogo);
    await waitFor(() => evaluate(q(relatedLogo + ' img') + '?.naturalWidth > 0'), 'logo chargé sur un produit associé');
    check(await evaluate(`getComputedStyle(${q(relatedLogo + ' .product-brand-tooltip')}).visibility === "visible"`), 'nom au survol du produit associé');
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await viewport(390, 844, true);
    await evaluate(q('[data-product-brand]') + '.scrollIntoView({ block: "center" })');
    check(await evaluate('document.documentElement.scrollWidth <= innerWidth && ' + q('[data-product-brand]') + '.getBoundingClientRect().right <= innerWidth'), 'bloc marque visible sans débordement sur mobile');
    await capture('fiche-produit-marque-mobile');
    await viewport(1440, 920);
    await page('/produit/dermatomes/', '.shop-product-summary h1');
    await waitFor(() => evaluate('location.pathname === "/produit/dermatomes/" && !document.querySelector("[data-product-brand]")'), 'fiche sans marque associée');
    await page('/boutique/?q=' + encodeURIComponent(monitorQuery), '.catalog-grid--single .catalog-card');
    check(!(await exists('.catalog-card .related-price')), 'prix catalogue réservé aux comptes autorisés');
    const catalogLogo = '.catalog-card [data-product-brand]';
    await waitFor(() => evaluate(q(catalogLogo + ' img') + '?.naturalWidth > 0'), 'logo chargé sur la carte du catalogue');
    await hover(catalogLogo);
    check(await evaluate(`getComputedStyle(${q(catalogLogo + ' .product-brand-tooltip')}).visibility === "visible"`), 'nom au survol de la carte du catalogue');
    await page('/compte/', '.account-form [name=email]');
    check(!(await exists('[data-account-margin]')), 'marge absente de la page de connexion');
    await fill('.account-form [name=email]', 'ui-client@example.test');
    await fill('.account-form [name=password]', password);
    await click('.account-form [type=submit]');
    await waitFor(() => exists('[data-profile-form]'), 'rendu du compte pro');
    check(await evaluate('document.querySelector("[data-account-margin]").textContent.includes("25") && document.querySelector("[data-account-orders]").textContent==="1" && document.querySelector("[data-account-quotes]").textContent==="1" && !document.body.textContent.includes("Devis de l’autre compte")'), 'tableau de bord limité aux données du client connecté');
    check(await exists('#mes-commandes details[open] li'), 'dernière commande dépliée dans le tableau de bord');
    check(await evaluate('document.querySelector("#mes-devis details[open]").textContent.includes("Devis du client connecté")'), 'dernier devis déplié dans le tableau de bord');
    await click('#mes-commandes summary');
    await click('#mes-devis summary');
    check(!(await exists('.account-panels details[open]')), 'détails repliables depuis les récapitulatifs');
    await capture('tableau-de-bord-client');
    for (const [width, height] of [[820, 1000], [390, 844]]) {
        await viewport(width, height, true);
        check(await evaluate('document.documentElement.scrollWidth <= innerWidth && document.querySelector("[data-account-margin]").getBoundingClientRect().width > 0'), 'tableau de bord sans débordement à ' + width + ' px');
    }
    await capture('tableau-de-bord-client-mobile');
    await viewport(1440, 920);
    check(!(await exists('[data-profile-panel][open]')), 'coordonnées repliées à l’arrivée');
    await click('[data-profile-link]');
    await waitFor(() => exists('[data-profile-panel][open]'), 'coordonnées ouvertes depuis leur carte');
    await click('[data-profile-skip]');
    await waitFor(() => exists('[data-profile-welcome][hidden]'), 'bienvenue masquée');
    await fill('[data-profile-form] [name=name]', 'Contact modifié dans Chrome');
    await click('[data-profile-form] button[type=submit]');
    await waitFor(() => evaluate(q('[data-profile-name]') + '.textContent==="Contact modifié dans Chrome"'), 'coordonnées après AJAX');
    check(true, 'onboarding et modification AJAX dans le compte professionnel');
    await fill('[data-profile-form] [name=phone]', '+212 522 00 00 00');
    await fill('[data-profile-form] [name=address]', '10 rue de recette');
    await fill('[data-profile-form] [name=city]', 'Casablanca');
    await fill('[data-profile-form] [name=country]', 'Maroc');
    await click('[data-profile-form] [name=same_address]');
    await click('[data-profile-form] button[type=submit]');
    await waitFor(() => evaluate(q('[data-profile-form] [name=shipping_address]') + '.value==="10 rue de recette"'), 'livraison renseignée pour commander');
    await page('/produit/modular-patient-monitor-2/', '.shop-regular-price s');
    check(await evaluate(`(() => {
        const base = document.querySelector('.shop-regular-price s');
        const net = document.querySelector('.shop-price');
        const gross = document.querySelector('.shop-price-ttc');
        return base.textContent.includes('528,75') && base.textContent.includes('TTC')
            && getComputedStyle(base).textDecorationLine.includes('line-through')
            && net.textContent.includes('337,50') && gross.textContent.includes('396,56')
            && gross.textContent.includes('Prix client')
            && document.querySelector('.shop-price-tax').textContent.includes('TVA 17,5')
            && parseFloat(getComputedStyle(gross).fontSize) < parseFloat(getComputedStyle(net).fontSize)
            && document.querySelector('.shop-client-discount').textContent.includes('Geste commercial −25')
            && !document.querySelector('.shop-product-discount');
    })()`), 'moniteur avec geste commercial, TTC catalogue barré et prix client réduit');
    await capture('prix-personnalise-moniteur');
    await click('[data-basket-add] button[value=basket]');
    await waitFor(() => evaluate(q('[data-basket-badge]') + '?.textContent === "1"'), 'moniteur ajouté pour vérifier le geste commercial');
    await page('/panier/', '[data-basket-unit-ttc]');
    check(await evaluate(`(() => {
        const reference = document.querySelector('[data-basket-reference-ttc]');
        const recap = document.querySelector('[data-basket-total-reference]');
        return reference.textContent.includes('528,75') && getComputedStyle(reference).textDecorationLine.includes('line-through')
            && document.querySelector('[data-basket-unit-ttc]').textContent.includes('396,56')
            && document.querySelector('[data-basket-client-discount]').textContent.includes('Geste commercial −25')
            && document.querySelector('[data-basket-line-discount]').hidden
            && !recap.hidden && recap.textContent.includes('Total catalogue') && recap.textContent.includes('528,75')
            && document.querySelector('[data-basket-discount-ttc]').textContent.includes('−132,19');
    })()`), 'geste commercial et économies TTC dans le panier');
    await click('[data-basket-remove]');
    await waitFor(() => exists('[data-basket-badge][hidden]'), 'moniteur retiré du panier de test');
    await page('/boutique/', '.catalog-search');
    await fill('.catalog-search [name=q]', monitorQuery);
    await click('.catalog-search [type=submit]');
    await waitFor(() => exists('.catalog-grid--single .catalog-card'), 'résultat unique du moniteur');
    check(await evaluate(`(() => {
        const card = document.querySelector('.catalog-card');
        return document.querySelector('#catalog-title').textContent === 'Résultats de recherche'
            && document.querySelector('.catalog-query').textContent.includes(${JSON.stringify(monitorQuery)})
            && card.querySelector('.related-price').textContent.includes('337,50')
            && card.getAttribute('href') === '/produit/modular-patient-monitor-2/'
            && document.querySelector('.catalog-grid--single').offsetWidth === card.offsetWidth;
    })()`), 'résultat unique en pleine largeur, prix personnalisé et accès au produit');
    await capture('recherche-moniteur');
    for (const [width, height] of [[820, 1000], [390, 844], [320, 820]]) {
        await viewport(width, height, true);
        await click('.catalog-groups summary');
        check(await evaluate(`(() => {
            const menu = document.querySelector('.catalog-groups[open] .category-filters');
            return menu.querySelectorAll('a').length > 1 && menu.getBoundingClientRect().left >= 0
                && menu.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
        })()`), 'recherche et liste des spécialités sans débordement à ' + width + ' px');
        await click('.catalog-groups summary');
        if (width === 390) await capture('recherche-moniteur-mobile');
    }
    await viewport(1440, 920);
    await click('.catalog-grid--single .catalog-card');
    await waitFor(() => exists('.shop-regular-price s'), 'accès à la fiche depuis la recherche');
    await page('/boutique/?q=reference-introuvable-relais-457', '.catalog-empty');
    check(!(await exists('.catalog-card')), 'état sans résultat');
    await click('.catalog-clear');
    await waitFor(() => evaluate('location.search === "" && document.querySelectorAll(".catalog-card").length > 1'), 'effacement de la recherche');
    await click('.pagination-nav [aria-label="Page 2"]');
    await waitFor(() => evaluate('location.search.includes("page=2") && document.querySelector(".pagination-nav [aria-current=page]")?.textContent === "2"'), 'pagination du catalogue');
    await showProduct();
    check(await evaluate(`(() => {
        const beforeDiscount = document.querySelector('.shop-regular-price s');
        return beforeDiscount.textContent.includes('564,00')
            && beforeDiscount.textContent.includes('TTC') && getComputedStyle(beforeDiscount).textDecorationLine.includes('line-through')
            && document.querySelectorAll('.shop-price-references s').length === 1
            && document.querySelector('.shop-price').textContent.includes('324,00')
            && document.querySelector('.shop-price-ttc').textContent.includes('380,70')
            && document.querySelector('.shop-client-discount').textContent.includes('Geste commercial −25')
            && document.querySelector('.shop-product-discount').textContent.includes('Remise produit −10');
    })()`), 'cumul successif du geste commercial et de la remise produit avec TTC catalogue barré');
    await capture('prix-promotionnel');
    await viewport(390, 844, true);
    check(await evaluate('document.documentElement.scrollWidth <= innerWidth && document.querySelector(".shop-discount").getBoundingClientRect().width > 0'), 'zone du prix remisé lisible sur mobile');
    await viewport(1440, 920);
    check(await exists('[data-basket-badge][hidden]'), 'badge masqué au départ pour un panier vide');
    await fill('[data-basket-add] [name=quantity]', '100');
    await click('[data-basket-add] button[value=basket]');
    await waitFor(() => evaluate(q('[data-basket-badge]:not([hidden])') + '?.textContent === "99+"'), 'badge du panier actualisé sans rechargement');
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-basket-link]' });
    const { nodes } = await cdp('Accessibility.queryAXTree', { nodeId, role: 'link', accessibleName: 'Mon panier 100 articles' });
    check(nodes.length === 1, 'quantité exacte accessible au lecteur d’écran');
    await page('/panier/', '[data-basket-line] input');
    check(await evaluate(q('[data-basket-badge]:not([hidden])') + '.textContent === "99+"'), 'badge visible après navigation');
    check(await evaluate(`(() => {
        const line = document.querySelector('[data-basket-line]');
        return line.querySelector('[data-basket-client-discount]').textContent.includes('Geste commercial −25')
            && line.querySelector('[data-basket-line-discount]').textContent.includes('Remise produit −10')
            && line.querySelector('[data-basket-reference-ttc]').textContent.includes('564,00')
            && line.querySelector('[data-basket-unit-ttc]').textContent.includes('380,70');
    })()`), 'remise et comparaison des prix TTC sur la ligne du panier');
    await fill('[data-basket-line] [name=quantity]', '1');
    await waitFor(() => evaluate(q('[data-basket-badge]') + '.textContent === "1"'), 'édition de la quantité et mise à jour du badge');
    await click('[data-basket-step="1"]');
    await waitFor(() => evaluate(q('[data-basket-badge]') + '.textContent === "2"'), 'ajout avec le bouton plus');
    check(await evaluate(q('[data-basket-total-ttc]') + '.textContent.includes("761,40") && ' + q('[data-basket-subtotal]') + '.textContent.includes("648,00")'), 'sous-total de ligne et TTC recalculés');
    check(await evaluate(q('[data-basket-total-reference-ttc]') + '.textContent.includes("128,00") && ' + q('[data-basket-discount-ttc]') + '.textContent.includes("−366,60")'), 'économies et TTC barré recalculés après modification des quantités');
    await waitFor(() => evaluate(q('.basket-line-image img') + '?.complete && ' + q('.basket-line-image img') + '.naturalWidth > 0'), 'vignette produit chargée dans le panier');
    await capture('panier-recapitulatif');
    for (const width of [820, 390, 320]) {
        await viewport(width, 920, true);
        check(await evaluate('(() => {const badge = document.querySelector("[data-basket-badge]"); return !badge.hidden && badge.getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;})()'), 'panier et badge visibles sans débordement à ' + width + ' px');
        if (width === 390) await capture('panier-et-badge-mobile');
    }
    await viewport(1440, 920);
    await click('[data-basket-step="-1"]');
    await waitFor(() => evaluate(q('[data-basket-badge]') + '.textContent === "1"'), 'quantité réduite avec le bouton moins');
    await click('[data-basket-remove]');
    await waitFor(() => exists('[data-basket-badge][hidden]'), 'badge masqué après retrait du dernier article');
    check(await exists('[data-basket-empty]:not([hidden])') && await exists('[data-quote-form][hidden]'), 'état vide et récapitulatif masqué après retrait');
    await showProduct();
    check(!(await exists('[data-basket-add] button[value=quote]')), 'article tarifé orienté vers la commande');
    await click('[data-basket-add] button[value=order]');
    await waitFor(() => exists('[data-basket-order]:enabled'), 'commande directe accessible depuis le produit');
    check(await evaluate(q('[data-basket-total]') + '.textContent.includes("324,00")') && !(await exists('[data-basket-quote]:enabled')), 'panier tarifé et prix promotionnel');

    await page('/produit/dermatomes/', '[data-basket-add] button[value=quote]');
    check(!(await exists('[data-basket-add] button[value=order]')), 'article sans prix orienté vers le devis');
    await fill('[data-basket-add] [name=quantity]', '2');
    await click('[data-basket-add] button[value=quote]');
    await waitFor(() => exists('[data-basket-quote]:enabled'), 'panier mixte accessible');
    check(await exists('[data-basket-order]:enabled') && await evaluate('document.querySelectorAll("[data-basket-line]").length===2'), 'commande et devis séparés dans le même panier');
    await evaluate('window.scrollTo(0, 0)');
    await capture('panier-mixte');
    await click('[data-basket-order]');
    await waitFor(() => evaluate(q('[data-shop-status] a') + '?.textContent.includes("commande")'), 'commande directe enregistrée');
    check(await evaluate('document.activeElement.matches("[data-shop-status]")'), 'confirmation de commande mise au premier plan');
    const orderLink = await evaluate(q('[data-shop-status] a') + '.getAttribute("href")');
    check(await evaluate('document.querySelectorAll("[data-basket-line]").length===1 && document.querySelector("[data-basket-quote]").disabled===false'), 'article sur devis conservé après la commande directe');
    await fill('[data-quote-form] [name=message]', 'Quantité à confirmer pour le service');
    await click('[data-basket-quote]');
    await waitFor(() => evaluate(q('[data-shop-status] a') + '?.textContent.includes("demande")'), 'demande de devis enregistrée');
    check(await exists('[data-basket-badge][hidden]'), 'badge vidé après envoi du devis');
    const quoteLink = await evaluate(q('[data-shop-status] a') + '.getAttribute("href")');
    const quoteId = Number(new URL(quoteLink, origin).searchParams.get('devis'));
    await page(orderLink, '.quote-history[open] .order-timeline');
    check(await evaluate(q('.quote-history[open] .order-timeline [aria-current=step]') + '.textContent.includes("Reçue")'), 'commande directe visible dans le compte');

    await switchAccount('ui-admin@example.test');
    await page('/admin/#quotes', '[data-record-card] [data-mode=edit]');
    await click('[data-record-card] [data-mode=edit]');
    check(await evaluate(q('[data-editor-title]') + '.textContent===' + JSON.stringify(`Demande n°${quoteId}`)), 'devis accessible dans le back-office');
    check(await evaluate('document.querySelector("[data-editor-sales-status]").textContent==="Reçue" && document.querySelector(".admin-sales-note").textContent.includes("Quantité à confirmer")'), 'devis avec statut et message du client séparés');
    await fill('dialog [name=status]', 'processing');
    check(await exists('[data-offer-fields][hidden][disabled]'), 'saisie du devis masquée pour un changement de statut seul');
    await fill('dialog [name=status]', 'offered');
    await fill('[data-offer-fields] [name=offer_unit]', '640.50');
    await fill('[data-offer-fields] [name=offer_message]', 'Offre validée pour deux équipements.');
    await capture('administration-reponse-devis');
    await click('[data-editor-save]');
    await waitFor(() => evaluate(q('[data-record-card]') + '?.textContent.includes("Offre envoyée")'), 'offre publiée dans le compte client');

    await switchAccount('ui-client@example.test');
    await page(quoteLink, '[data-accept-quote]');
    check(await evaluate(q('.quote-history[open] .account-quote-offer') + '.textContent.includes("1 505,18") && ' + q('.account-quote-offer .quote-note') + '.textContent.includes("deux équipements")'), 'offre chiffrée et message visibles sur le devis du client');
    await capture('offre-client');
    await click('[data-accept-quote] button');
    await waitFor(() => evaluate(q('.quote-history[open] .order-timeline [aria-current=step]') + '?.textContent.includes("Reçue") && location.search.includes("commande=")'), 'conversion du devis et ouverture de la commande');
    const convertedLink = await evaluate('location.pathname + location.search + location.hash');
    const convertedId = Number(new URL(convertedLink, origin).searchParams.get('commande'));
    check(await evaluate(q('.quote-history[open]') + '.textContent.includes("1 505,18")'), 'prix de l’offre repris par la commande');

    await switchAccount('ui-admin@example.test');
    await page('/admin/#orders', '[data-record-card] [data-mode=edit]');
    for (const [value, label] of [['confirmed','Confirmée'], ['preparing','En préparation'], ['shipped','Expédiée'], ['fulfilled','Livrée']]) {
        await click('[data-record-card] [data-mode=edit]');
        check(await evaluate(q('[data-editor-title]') + '.textContent===' + JSON.stringify(`Commande n°${convertedId}`)), 'commande issue du devis sélectionnée');
        check(await exists('[data-editor-save]:disabled') && await exists('.admin-sales-timeline [aria-current=step] time'), 'étape actuelle datée et validation en attente du choix');
        if (value === 'confirmed') {
            check(await evaluate(`(() => {
                const sheet = document.querySelector('.admin-sales-sheet');
                return sheet.querySelector('.admin-sales-origin').textContent.includes('n°${quoteId}')
                    && sheet.querySelector('.admin-sales-item-values').textContent.includes('640,50')
                    && sheet.querySelector('.admin-sales-totals').textContent.includes('17,5')
                    && sheet.querySelector('.admin-sales-grand-total').textContent.includes('505,18')
                    && sheet.textContent.includes('10 rue de recette');
            })()`), 'fiche de commande avec provenance, articles, TVA historique et adresse');
            await capture('administration-detail-commande');
            for (const width of [768, 390, 320]) {
                await viewport(width, 920);
                check(await evaluate('(() => { const body = document.querySelector("[data-editor-fields]"); return body.scrollWidth <= body.clientWidth && document.documentElement.scrollWidth <= innerWidth; })()'), 'fiche de commande lisible à ' + width + ' px');
            }
            await capture('administration-detail-commande-mobile');
            await viewport(1440, 920);
        }
        await fill('dialog [name=status]', value);
        await click('[data-editor-save]');
        await waitFor(() => evaluate(q('[data-record-card]') + '?.textContent.includes(' + JSON.stringify(label) + ')'), 'étape de commande ' + label);
    }
    await click('[data-record-card] [data-mode=edit]');
    check(await exists('[data-editor-save][hidden]') && await evaluate(q('[data-editor-sales-status]') + '.textContent === "Livrée"'), 'fiche terminée consultable en lecture seule');
    await click('dialog footer [data-editor-close]');
    await switchAccount('ui-client@example.test');
    await page(convertedLink, '.quote-history[open] .order-timeline');
    check(await evaluate('document.querySelector(".quote-history[open] [aria-current=step]").textContent.includes("Livrée") && document.querySelectorAll(".quote-history[open] .order-timeline time").length===5'), 'toutes les étapes datées visibles pour la commande livrée');
    await capture('suivi-commande');
    await page('/compte/', '#mes-devis details[open] .quote-order-link');
    await waitFor(() => evaluate('(() => {const photo = document.querySelector(".quote-offer-photo img"); return photo?.complete && photo.naturalWidth > 0;})()'), 'photo du produit dans l’offre de devis');
    check(await evaluate('document.querySelectorAll("#mes-commandes details[open]").length===1 && document.querySelectorAll("#mes-devis details[open]").length===1 && document.querySelector("[aria-current=step] .icon use").getAttribute("href")==="#i-check-circle"'), 'commande livrée et devis associé dans le tableau de bord');
    await capture('tableau-de-bord-livraison');
    for (const width of [768, 390, 320]) {
        await viewport(width, 920, true);
        check(await evaluate('document.documentElement.scrollWidth <= innerWidth && document.querySelector(".quote-offer-photo img").getBoundingClientRect().width > 0'), 'offre illustrée et étapes sans débordement à ' + width + ' px');
    }
    await evaluate('document.querySelector(".account-quote-offer").scrollIntoView({block:"center"})');
    await capture('tableau-de-bord-livraison-mobile');
    await click('#mes-commandes .quote-history:nth-of-type(2) summary');
    check(await evaluate('document.querySelectorAll("#mes-commandes details[open]").length===1 && Boolean(document.querySelector("#mes-commandes .quote-history:nth-of-type(2)[open]"))'), 'une commande dépliée à la fois');
    await viewport(1440, 920);
    await page('/', '[data-assembly]');
    await waitFor(() => evaluate('document.fonts.status==="loaded"'), 'chargement des polices');
    check(await exists('video') && await exists('[data-assembly]'), 'accueil avec vidéo et scène du lit');
    const navLinks = () => evaluate('Array.from(document.querySelectorAll(".shop-nav-links a"), a => a.getAttribute("href")+" "+a.textContent.trim()).join("|")');
    const homepageNav = await navLinks();
    for (const url of ['/realisations/', '/a-propos/', '/actualites/', '/boutique/', '/service-apres-vente/', '/contact/', '/compte/']) {
        await page(url, '.shop-header--dock .shop-nav-contact');
        check(await navLinks() === homepageNav && await exists('.shop-search') && await exists('.shop-nav-contact svg'), 'menu partagé ' + url);
    }
    await page('/realisations/', '.shop-nav-links [aria-current=page]');
    check(await evaluate('document.querySelector(".shop-nav-links [aria-current=page]").textContent.includes("Réalisations") && getComputedStyle(document.querySelector(".shop-nav-links [aria-current=page]")).borderRadius==="999px"'), 'pastille active sur Réalisations');
    await click('.shop-universes summary');
    check(await exists('.shop-universes details[open] .mega-panel'), 'méga-menu ouvert depuis une page interne');
    await click('.shop-universes [data-nav-close]');
    await capture('menu-realisations');
    await viewport(390, 844, true);
    await page('/contact/', '.shop-nav-contact[aria-current=page]');
    const mobileMenu = () => evaluate('(() => {const links=document.querySelector(".shop-nav-links"); const active=links.querySelector("[aria-current=page]"); return document.documentElement.scrollWidth<=innerWidth && active.getBoundingClientRect().right<=links.getBoundingClientRect().right+1;})()');
    await waitFor(mobileMenu, 'rubrique active sur mobile');
    check(true, 'menu mobile sans débordement, rubrique active visible');
    await viewport(1440, 920);
    await page('/', '[data-assembly]');
    await capture('accueil');
    await evaluate('document.querySelector("[data-assembly]").scrollIntoView({block:"start"})');
    await waitFor(() => exists('[data-assembly].has-motion'), 'animation du lit chargée');
    await click('[data-jump="0.995"]');
    await waitFor(() => exists('[data-jump="0.995"][aria-current=step]'), 'arrivée au lit assemblé');
    check(await evaluate('Array.from(document.querySelectorAll("[data-stage] img")).every(image => image.complete && image.naturalWidth > 0)'), 'scène du lit assemblé avec toutes les pièces chargées');
    check(failures.length === 0, 'aucune exception JavaScript ni réponse HTTP en erreur sur les écrans visités ' + failures.join(' ; '));
} finally {
    socket?.close();
    browser?.kill();
    server.kill();
    closeSync(browserLog);
    closeSync(serverLog);
    process.stdout.write('Captures et journaux : ' + run + '\n');
}
