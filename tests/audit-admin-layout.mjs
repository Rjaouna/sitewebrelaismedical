import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtempSync, openSync, closeSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const requireTool = createRequire(new URL('../var/typo-tools/package.json', import.meta.url));
const { chromium } = requireTool('playwright-core');
const axe = requireTool.resolve('axe-core/axe.min.js');
const before = process.argv.includes('--before');
const scratch = mkdtempSync(path.resolve('var', before ? 'admin-ux-before-' : 'admin-ux-after-'));
const password = randomBytes(18).toString('hex');
const env = { ...process.env, APP_ENV: 'prod', APP_DEBUG: '0', APP_SECRET: randomBytes(32).toString('hex'), RELAIS_COMMERCE_DB: path.join(scratch, 'catalog.sqlite'), RELAIS_MEDIA_DIR: path.join(scratch, 'media'), RECIPE_PASSWORD: password };
const seed = spawnSync('php', ['-d', 'xdebug.mode=off'], { env, encoding: 'utf8', input: String.raw`<?php
require 'vendor/autoload.php';
$store = new App\Commerce\Store(getcwd());
$accounts = new App\Commerce\Accounts($store);
$password = getenv('RECIPE_PASSWORD');
$accounts->addAdmin('layout-audit@example.test', 'Administration de recette', $password);
for ($index = 1; $index <= 6; ++$index) {
    $accounts->saveClient(['name'=>'Contact de recette '.$index,'company'=>'Établissement professionnel de recette '.$index,'email'=>'client-'.$index.'@exemple-de-recette.test','password'=>$password,'margin'=>'25','enabled'=>true], null);
}
$accounts->registerClient(['ice'=>'000000000000017', 'name'=>'Contact en attente', 'email'=>'waiting-layout@example.test', 'password'=>$password, 'confirmation'=>$password], ['company'=>'Établissement à vérifier','city'=>'Rabat']);
$timezone = new DateTimeZone('Africa/Casablanca');
$today = (new DateTimeImmutable('today', $timezone))->setTime(7, 0);
$zones = new App\Commerce\Zones($store, new App\Commerce\CommerceEntities($store));
$zoneIds = [
    $zones->save(['name'=>'Zone de recette','code'=>'AUDIT','colour'=>'#186f7a','active'=>true,'map_city'=>'casablanca']),
    $zones->save(['name'=>'Secteur de Rabat','code'=>'RAB','active'=>true,'map_city'=>'rabat']),
    $zones->save(['name'=>'Zone sans ville','code'=>'SANS','active'=>true]),
];
$catalogue = [
    ['Moniteur multiparamétrique', 'Anesthésie', 'anesthesie'],
    ['Lit de soins intensifs', 'Mobilier hospitalier', 'mobilier-hospitalier'],
    ['Table d’opération', 'Bloc opératoire', 'bloc-operatoire'],
    ['Dermatome électrique', 'Transplantation cutanée', 'transplantation-cutanee'],
    ['Respirateur de transport', 'Réanimation', 'reanimation'],
];
$orders = [
    [new DateTimeImmutable('2025-01-31 09:00', $timezone), 12500, 0],
    [new DateTimeImmutable('2025-01-31 15:00', $timezone), 7500, 1],
    [new DateTimeImmutable('2025-02-12 09:00', $timezone), 24000, 2],
];
foreach ([0 => 435000, 1 => 240000, 4 => 385000, 7 => 167500, 8 => 326000, 12 => 659000, 15 => 288000, 18 => 420000, 23 => 247500, 27 => 195000] as $offset => $total) {
    $orders[] = [$today->modify("-$offset days"), $total, $offset % 5];
}
foreach ([1 => 2960000, 2 => 1840000, 3 => 2350000, 4 => 1465000, 5 => 837000] as $offset => $total) {
    $orders[] = [$today->modify('first day of this month')->modify("-$offset months"), $total, $offset % 5];
}
foreach ($orders as $index => [$date, $total, $product]) {
    [$name, $category, $slug] = $catalogue[$product];
    $snapshot = json_encode(['company'=>'Établissement de recette','name'=>'Contact','email'=>'client-1@exemple-de-recette.test','contact'=>[],
        'lines'=>[['name'=>$name,'path'=>'/produit/recette-'.$product.'/','category'=>'/categorie-produit/'.$slug.'/','category_name'=>$category,'unit'=>$total,'quantity'=>1]]]);
    $zoneId = $zoneIds[$product % count($zoneIds)];
    $zoneLabel = $store->query('SELECT name FROM commercial_zone WHERE id = ?', [$zoneId])->fetchColumn();
    $store->query('INSERT INTO sales_order(token,account_id,status,created_at,currency,total,tax,snapshot,zone_id,zone_label) VALUES (?,?,?,?,?,?,?,?,?,?)',
        ['layout-order-'.$index,2,'confirmed',$date->getTimestamp(),'MAD',$total,intdiv($total,5),$snapshot,$zoneId,$zoneLabel]);
}
$receivedSnapshot = json_encode(['company'=>'Établissement de recette','name'=>'Contact','email'=>'client-1@exemple-de-recette.test','contact'=>[],
    'lines'=>[['name'=>'Commande reçue de recette','path'=>'/produit/recette-recue/','category'=>'/categorie-produit/anesthesie/','category_name'=>'Anesthésie','unit'=>19000,'quantity'=>1]]]);
$store->query('INSERT INTO sales_order(token,account_id,status,created_at,currency,total,tax,snapshot,zone_id,zone_label) VALUES (?,?,?,?,?,?,?,?,?,?)',
    ['layout-order-received',2,'new',$today->getTimestamp(),'MAD',19000,3800,$receivedSnapshot,$zoneIds[0],'Zone de recette']);
$store->query("INSERT INTO quote(token,account_id,status,created,value) VALUES (?,?,?,?,?)", ['layout-quote',2,'new',gmdate(DATE_ATOM),json_encode(['company'=>'Établissement de recette','email'=>'client-1@exemple-de-recette.test','total'=>12500,'currency'=>'MAD','message'=>'Demande de recette','lines'=>[]])]);
$store->save('pages', '/pages/recette/', ['path'=>'/pages/recette/', 'name'=>'Page CMS de recette', 'published'=>true, 'kind'=>'pages', 'description'=>'<p>Contenu éditorial de recette.</p>', 'gallery'=>[]]);
$store->save('brands', '/marques/recette/', ['path'=>'/marques/recette/', 'name'=>'Marque de recette', 'published'=>true, 'kind'=>'brands', 'description'=>'<p>Présentation de la marque.</p>', 'gallery'=>[]]);
$filename = str_repeat('a',32).'.png';
$folder = getenv('RELAIS_MEDIA_DIR');
mkdir($folder);
copy('assets/images/brand-mark.png', $folder.'/'.$filename);
$store->save('media', $filename, ['name'=>'Image de recette.png','path'=>'/medias/'.$filename,'type'=>'image/png','bytes'=>filesize($folder.'/'.$filename),'created'=>gmdate(DATE_ATOM)]);
$store->query("INSERT INTO activity_log(actor_id,resource,operation,subject,created_at) VALUES (?,?,?,?,?)", [1,'products','save','/produit/recette/',time()]);
` });
assert.equal(seed.status, 0, seed.stderr + seed.stdout);
const listener = net.createServer();
await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const log = openSync(path.join(scratch, 'server.log'), 'a');
const server = spawn('php', ['-d', 'variables_order=EGPCS', '-d', 'xdebug.mode=off', '-S', `127.0.0.1:${port}`, '-t', 'public'], { env, windowsHide: true, stdio: ['ignore', 'ignore', log] });
const widths = [320, 360, 390, 768, 1024, 1280, 1440, 1920, 2560];
const results = {};
const editors = {};
const errors = [];

async function checkDashboardCharts(page) {
    await page.setViewportSize({ width: 1440, height: 950 });
    await page.goto(origin + '/admin/#overview');
    const form = page.locator('[data-stats-form]');
    await page.getByRole('heading', { level: 2, name: 'Commandes à confirmer' }).waitFor();
    assert.match(await page.locator('[data-stats-orders-pending]').innerText(), /1 commande · 190,00.*MAD HT/);
    await page.getByRole('link', { name: 'Voir les commandes reçues' }).evaluate((link) => {
        if (link.getAttribute('href') !== '#orders/new') throw new Error('Destination des commandes reçues incorrecte.');
    });
    await form.locator('[name=period]').selectOption('custom');
    await form.locator('[name=from]').fill('2025-01-01');
    await form.locator('[name=to]').fill('2025-02-16');
    await page.waitForFunction(() => {
        const canvas = document.querySelector('[data-sales-chart][data-grain=month]');
        return canvas && window.Chart.getChart(canvas)?.data.datasets[0].data.join(',') === '200,240';
    });
    const values = (grain) => page.locator('[data-sales-chart][data-grain=' + grain + ']').evaluate((canvas) => window.Chart.getChart(canvas).data.datasets[0].data);
    const daily = await values('day');
    assert.equal(daily.length, 31);
    assert.deepEqual(daily.filter((value) => value > 0), [200, 240]);
    await page.locator('.admin-dashboard-day [name=indicator]').selectOption('orders');
    assert.deepEqual((await values('day')).filter((value) => value > 0), [2, 1]);
    assert.deepEqual(await values('month'), [200, 240]);
    assert.equal(await page.locator('[data-category-chart]').evaluate((canvas) => window.Chart.getChart(canvas).data.datasets[0].data.reduce((sum, cents) => sum + cents)), 44000);
    const productChart = page.locator('[data-product-trend-chart]');
    const productValues = () => productChart.evaluate((canvas) => window.Chart.getChart(canvas).data.datasets.map(({ data }) => data));
    assert.deepEqual(await productValues(), [[0, 240], [125, 0], [75, 0]]);
    const legend = page.locator('[data-product-series="0"]');
    await legend.focus();
    await page.keyboard.press('Space');
    assert.equal(await legend.getAttribute('aria-pressed'), 'false');
    assert.equal(await productChart.evaluate((canvas) => window.Chart.getChart(canvas).isDatasetVisible(0)), false);
    await page.locator('[name=product_grain]').selectOption('day');
    assert.deepEqual((await productValues()).map((series) => series.filter((value) => value > 0)), [[240], [125], [75]]);
    assert.deepEqual((await productValues()).map((series) => series.length), [31, 31, 31]);
    assert.equal(await productChart.evaluate((canvas) => window.Chart.getChart(canvas).isDatasetVisible(0)), false);
    const map = page.locator('.admin-zone-map img');
    await map.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('.admin-zone-map img')?.naturalWidth === 900);
    const citySelect = page.getByRole('combobox', { name: 'Ville repère', exact: true });
    await citySelect.focus();
    await page.keyboard.press('c');
    assert.equal(await citySelect.inputValue(), 'casablanca');
    assert.match(await page.locator('[data-zone-marker=casablanca].is-selected').innerText(), /Casablanca\s+125,00/);
    assert.equal(await page.locator('[data-zone-city]:visible').count(), 1);
    assert.match(await page.locator('[data-zone-city]:visible').innerText(), /Zone de recette\s+Casablanca\s+1\s+125,00/);
    await page.keyboard.press('Home');
    assert.equal(await page.locator('[data-zone-city]:visible').count(), 3);
    assert.match(await page.getByRole('row', { name: /Zone sans ville/ }).innerText(), /Ville non renseignée\s+1\s+240,00/);
    await form.locator('[name=period]').selectOption('last30');
    await page.waitForFunction(() => {
        const canvas = document.querySelector('[data-sales-chart][data-grain=day]');
        return canvas && window.Chart.getChart(canvas)?.data.datasets[0].data.length === 30;
    });
    const annualResponse = page.waitForResponse((response) => response.url().includes('/admin/api/stats?period=last12'));
    await form.locator('[name=period]').selectOption('last12');
    const annualReport = await (await annualResponse).json();
    const annualStart = new Date(annualReport.range.today.slice(0, 7) + '-01T12:00:00Z');
    annualStart.setUTCMonth(annualStart.getUTCMonth() - 11);
    assert.equal(annualReport.range.from, annualStart.toISOString().slice(0, 10));
    assert.equal(annualReport.range.to, annualReport.range.today);
    assert.equal(await page.locator('[name=product_grain]').inputValue(), 'day');
    await page.setViewportSize({ width: 390, height: 900 });
    await form.locator('summary').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await form.getByRole('button', { name: 'Réinitialiser' }).click();
    await page.waitForFunction(() => {
        const canvas = document.querySelector('[data-sales-chart][data-grain=month]');
        return canvas && window.Chart.getChart(canvas)?.data.datasets[0].data.length === 12;
    });
    for (const width of [1440, 768, 390]) {
        await page.setViewportSize({ width, height: 950 });
        const products = page.locator('.admin-dashboard-leaders');
        const zones = page.locator('[data-zone-report]');
        assert.ok(await products.evaluate((element) => element.scrollWidth <= element.clientWidth));
        assert.ok(await zones.evaluate((element) => element.scrollWidth <= element.clientWidth));
        await products.screenshot({ path: path.join(scratch, `courbes-produits-${width}.png`) });
        await zones.screenshot({ path: path.join(scratch, `carte-zones-${width}.png`) });
    }
    await form.locator('summary').click();
    await form.locator('[name=client]').selectOption('7');
    await page.getByText('Aucun chiffre d’affaires à répartir.').waitFor();
    assert.equal(await page.locator('[data-product-trend-chart]').count(), 0);
    assert.equal(await page.locator('[data-zone-marker]').count(), 0);
    assert.equal(await page.getByText('Aucune vente par zone sur la sélection.').count(), 1);
    await page.waitForFunction(() => Boolean(window.Chart?.getChart(document.querySelector('[data-sales-chart][data-grain=month]'))));
    assert.deepEqual(await values('month'), Array(12).fill(0));
    await form.getByRole('button', { name: 'Réinitialiser' }).click();
    console.log('Graphiques jour, mois, produits et catégories, carte, navigation clavier, filtres et états vides validés.');
}

async function checkEditors(page, routes, pageSections) {
    const large = { width: 1440, height: 950 };
    const dialog = page.locator('[data-admin-dialog][open]');
    for (const section of routes) {
        await page.setViewportSize(large);
        await page.goto(origin + '/admin/#' + section);
        await page.locator(`[data-section="${section.split('/')[0]}"][aria-current=page]`).waitFor();
        if (pageSections[section]) await page.getByRole('heading', { level: 1, name: pageSections[section], exact: true }).waitFor();
        await page.locator('[data-admin-content][aria-busy=false]').waitFor();
        const primary = page.locator('[data-admin-create]:visible');
        const edit = page.locator('[data-admin-content] [data-mode=edit]:visible').first();
        const groups = await page.locator('[data-content-block], [data-settings-group]').all();
        const actions = [...groups];
        if (await primary.count()) actions.push(primary);
        if (await edit.count()) actions.push(edit);
        for (const action of actions) {
            await action.click();
            await dialog.waitFor();
            const title = await dialog.getByRole('heading', { level: 2 }).first().textContent();
            const checks = [];
            for (const width of [1440, 768, 390]) {
                await page.setViewportSize({ width, height: 950 });
                const fits = await dialog.evaluate((element) => {
                    const bounds = element.getBoundingClientRect();
                    const body = element.querySelector('[data-editor-fields]');
                    const footer = element.querySelector('footer').getBoundingClientRect();
                    return bounds.width === innerWidth && bounds.height === innerHeight
                        && body.scrollWidth <= body.clientWidth + 1 && footer.bottom <= innerHeight;
                });
                assert.ok(fits, section + ', ' + title + ' sans débordement à ' + width);
                checks.push(width);
            }
            (editors[section] ??= []).push({ title, checks });
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await page.setViewportSize(large);
        }
    }
    console.log(Object.values(editors).flat().length, 'formulaires administratifs vérifiés sur les trois formats.');
}

async function checkPagePickers(page) {
    await page.goto(origin + '/admin/#site-content/accueil');
    await page.locator('[data-content-block=lit]').click();
    const dialog = page.locator('dialog[open]');
    const cancel = dialog.getByRole('button', { name: 'Annuler', exact: true });
    const picker = dialog.locator('[data-media-picker]:has([name=bed_still_image])');
    const image = picker.locator('[data-picker-preview] img');
    await image.waitFor();
    assert.equal(await picker.locator('[name=bed_still_image]').getAttribute('type'), 'hidden');
    await page.waitForFunction(() => document.querySelector('[data-picker-preview] img')?.naturalWidth > 0);
    assert.equal(await picker.locator('[data-picker-value]').inputValue(), 'images/bed-assembled.webp');
    for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 950 });
        await picker.scrollIntoViewIfNeeded();
        assert.ok(await dialog.evaluate((element) => element.scrollWidth <= innerWidth), 'Sélecteur sans débordement à ' + width);
        if (width !== 768) await page.screenshot({ path: path.join(scratch, `lit-media-picker-${width}.png`) });
    }

    const destination = dialog.locator('[data-destination-picker]:has([name=bed_catalog_link])');
    const select = destination.locator('select');
    const custom = destination.getByRole('textbox', { name: 'Adresse du lien' });
    assert.ok(await select.locator('option:checked').textContent().then((label) => label.toLowerCase().includes('lits')));
    assert.equal(await custom.isVisible(), false);
    await select.selectOption('custom');
    await custom.fill('https://example.test/catalogue');
    assert.equal(await destination.locator('[data-destination-value]').inputValue(), 'https://example.test/catalogue');
    await select.selectOption('/contact/');
    assert.equal(await custom.isVisible(), false);

    const library = picker.getByRole('button', { name: 'Médiathèque' });
    await library.click();
    const search = picker.getByRole('searchbox');
    assert.ok(await search.evaluate((element) => document.activeElement === element));
    const fixture = picker.getByRole('button', { name: 'Image de recette.png' });
    await fixture.waitFor();
    await search.fill('inexistant');
    await picker.getByText('Aucun résultat pour cette recherche.').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await library.getAttribute('aria-expanded'), 'false');
    assert.ok(await dialog.isVisible());
    await library.click();
    await search.fill('recette');
    await fixture.click();
    assert.match(await image.getAttribute('src'), /\/medias\/a{32}\.png$/);
    await picker.getByRole('button', { name: 'Rétablir le média d’origine' }).click();
    assert.equal(await picker.locator('[data-picker-value]').inputValue(), 'images/bed-assembled.webp');

    const uploadResponse = () => page.waitForResponse((response) => response.url() === origin + '/admin/api/media' && response.request().method() === 'POST');
    const input = picker.locator('[data-picker-upload]');
    const refused = uploadResponse();
    await input.setInputFiles({ name: 'fausse-image.png', mimeType: 'image/png', buffer: Buffer.from('%PDF-1.7\n') });
    assert.equal((await refused).status(), 422);
    await picker.getByText('Choisissez une image JPEG, PNG ou WebP.').waitFor();
    const imported = uploadResponse();
    const chooser = page.waitForEvent('filechooser');
    await picker.locator('.admin-picker-upload').click();
    await (await chooser).setFiles('assets/images/brand-mark.png');
    const upload = await imported;
    assert.ok(upload.ok(), await upload.text());
    const { item } = await upload.json();
    await picker.getByText('brand-mark.png', { exact: true }).waitFor();
    assert.equal(await image.getAttribute('src'), item.path);
    const saved = page.waitForResponse((response) => response.url() === origin + '/admin/api/site-content' && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    const publication = await saved;
    assert.ok(publication.ok(), await publication.text());
    await dialog.waitFor({ state: 'hidden' });

    const front = await page.context().newPage();
    try {
        await front.goto(origin + '/');
        const still = front.locator('.assembly-still');
        assert.equal(await still.getAttribute('src'), item.path);
        await still.scrollIntoViewIfNeeded();
        await front.waitForFunction(() => document.querySelector('.assembly-still')?.naturalWidth > 0);
        assert.equal(await front.locator('.assembly-actions a').first().getAttribute('href'), '/contact/');
    } finally {
        await front.close();
    }

    await page.locator('[data-content-block=lit]').click();
    assert.equal(await picker.locator('[data-picker-value]').inputValue(), item.path);
    await cancel.click();

    await page.locator('[data-content-block=banniere]').click();
    const video = dialog.locator('[data-media-picker=video]');
    assert.equal(await video.locator('video').count(), 1);
    await video.getByRole('button', { name: 'Médiathèque' }).click();
    await video.getByText('Aucun fichier compatible dans la médiathèque.').waitFor();
    await video.getByRole('button', { name: 'Retirer la vidéo' }).click();
    assert.equal(await video.locator('[data-picker-value]').inputValue(), '');
    await video.getByRole('button', { name: 'Rétablir le média d’origine' }).click();
    assert.equal(await video.locator('[data-picker-value]').inputValue(), 'videos/homepage-video.mp4');
    await cancel.click();
    await dialog.getByText('Des modifications sont en cours. Fermez une seconde fois pour les abandonner.').waitFor();
    await cancel.click();
    await dialog.waitFor({ state: 'hidden' });

    await page.goto(origin + '/admin/#categories');
    const editCategory = page.locator('[data-mode=edit]').first();
    await editCategory.click();
    const categoryUniverse = dialog.locator('select[name=parent]');
    if (!await categoryUniverse.inputValue()) await categoryUniverse.selectOption({ index: 1 });
    const category = dialog.locator('[data-media-picker=image]');
    assert.equal(await category.locator('[name=image]').getAttribute('type'), 'hidden');
    await category.getByRole('button', { name: 'Médiathèque' }).click();
    await category.getByRole('button', { name: 'Image de recette.png' }).click();
    const updateCategory = page.waitForResponse((response) => response.url() === origin + '/admin/api/categories' && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    const categoryResult = await updateCategory;
    assert.ok(categoryResult.ok(), await categoryResult.text());
    await dialog.waitFor({ state: 'hidden' });
    await editCategory.click();
    assert.match(await category.locator('[data-picker-preview] img').getAttribute('src'), /\/medias\/a{32}\.png$/);
    await cancel.click();
    console.log('Médias et destinations validés dans Chrome, modification enregistrée et lue sur l’accueil.');
}

let browser;
try {
    for (let attempt = 0; attempt < 35; ++attempt) {
        if (await fetch(origin + '/compte/').then((response) => response.ok).catch(() => false)) break;
        await delay(200);
    }
    browser = await chromium.launch({ executablePath: process.env.RELAIS_TEST_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/compte/?retour=%2Fadmin%2F');
    await page.locator('input[name=email]').fill('layout-audit@example.test');
    await page.locator('input[name=password]').fill(password);
    await page.locator('form.account-form button[type=submit]').click();
    await page.waitForURL(origin + '/admin/');
    await page.locator('[data-admin-content][aria-busy=false]').waitFor();
    const sections = await page.locator('[data-section]').evaluateAll((links) => links.map(({ dataset }) => dataset.section));
    await page.goto(origin + '/admin/#site-content');
    await page.locator('.admin-page-tile').first().waitFor();
    const pageSections = await page.locator('.admin-page-tile').evaluateAll((links) => Object.fromEntries(links.map((link) => [link.getAttribute('href').slice(1), link.querySelector('h2').textContent])));
    const routes = [...sections, ...Object.keys(pageSections)];
    const editorsOnly = process.argv.includes('--editors-only');
    for (const section of editorsOnly ? [] : routes) {
        await page.goto(origin + '/admin/#' + section);
        await page.locator(`[data-section="${section.split('/')[0]}"][aria-current=page]`).waitFor({ state: 'attached' });
        if (pageSections[section]) await page.getByRole('heading', { level: 1, name: pageSections[section], exact: true }).waitFor();
        await page.locator('[data-admin-content][aria-busy=false]').waitFor();
        assert.equal(await page.locator('[data-retry]').count(), 0, section);
        if (!before && section === 'overview') {
            await page.locator('[data-stats-results]').waitFor();
            await page.waitForFunction(() => Boolean(window.Chart?.getChart(document.querySelector('[data-sales-chart]'))));
        }
        const samples = [];
        for (const width of before ? [390, 768, 1440] : widths) {
            await page.setViewportSize({ width, height: 950 });
            if (!before && ['clients', 'pending'].includes(section)) {
                await page.locator(width >= 1200 ? '.admin-client-table' : '.admin-client-cards').waitFor();
            }
            await page.evaluate(() => document.fonts.ready);
            const dimensions = await page.evaluate(() => {
                const grid = document.querySelector('.admin-grid, .admin-overview,.admin-page-grid,.admin-media-grid,.admin-settings');
                const menu = document.querySelector('.admin-nav a');
                const sidebar = document.querySelector('.admin-sidebar');
                const sidebarStyle = getComputedStyle(sidebar);
                const mobileExtraSpace = sidebar.getBoundingClientRect().height - sidebar.querySelector('.admin-sidebar-heading').getBoundingClientRect().height
                    - parseFloat(sidebarStyle.paddingTop) - parseFloat(sidebarStyle.paddingBottom);
                return { width: innerWidth, scroll: document.documentElement.scrollWidth, grid: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : null, menuFont: getComputedStyle(menu).fontWeight, menuSize: getComputedStyle(menu).fontSize, mobileExtraSpace };
            });
            samples.push(dimensions);
            if ([390, 768, 1440].includes(width)) {
                await page.screenshot({ path: path.join(scratch, `${section.replace('/', '-')}-${width}.png`) });
            }
            if (!before && section === 'overview' && width === 1440) {
                await page.screenshot({ path: path.join(scratch, 'tableau-de-bord-complet.png'), fullPage: true });
            }
        }
        const accessibility = [];
        let zoom;
        if (!before) {
            await page.addScriptTag({ path: axe });
            for (const width of [390, 1440]) {
                await page.setViewportSize({ width, height: 950 });
                const violations = await page.evaluate(async () => (await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa'] } })).violations.map(({ id, nodes }) => ({ id, selectors: nodes.map(({ target }) => target.join(' ')) })));
                accessibility.push({ width, violations });
            }
            await page.setViewportSize({ width: 770, height: 950 });
            const zoomStyle = await page.addStyleTag({ content: ':root { font-size: 200% !important; }' });
            zoom = await page.evaluate(() => ({
                scroll: document.documentElement.scrollWidth,
                overflowing: Array.from(document.querySelectorAll('.admin-main-inner *')).filter((element) => element.getBoundingClientRect().right > innerWidth + 1).slice(0, 8).map((element) => element.className || element.localName),
            }));
            await zoomStyle.evaluate((element) => element.remove());
        }
        results[section] = { samples, accessibility, zoom };
        console.log(section, JSON.stringify(samples.map(({ width, scroll, grid }) => [width, scroll, grid])), JSON.stringify(accessibility.flatMap(({ violations }) => violations)), zoom?.scroll > 770 ? JSON.stringify(zoom) : '');
    }
    if (!before && editorsOnly) {
        await checkEditors(page, routes, pageSections);
        assert.deepEqual(errors, []);
    }
    if (!before && !editorsOnly) {
        await checkDashboardCharts(page);
        await checkPagePickers(page);
        await page.goto(origin + '/admin/#products');
        await page.locator('[data-record-card]').first().waitFor();
        await page.getByRole('button', { name: 'Tableau', exact: true }).click();
        await page.locator('[data-records] table').waitFor();
        await page.getByRole('button', { name: 'Cartes', exact: true }).click();
        await page.locator('[data-record-card]').first().waitFor();
        await page.goto(origin + '/admin/#clients');
        await page.setViewportSize({ width: 1200, height: 950 });
        const table = page.locator('.admin-client-table');
        await table.waitFor();
        assert.deepEqual(await table.locator('thead th').allTextContents(), [
            'Entreprise', 'Contact', 'Adresse e-mail', 'ICE', 'Zone commerciale', 'Geste commercial', 'Statut du compte', 'Actions',
        ]);
        await table.locator('tbody tr').first().waitFor();
        assert.ok(await table.evaluate((element) => element.scrollWidth <= element.parentElement.clientWidth));
        const row = table.locator('tbody tr:has([data-mode=access], [aria-label="Modifier la fiche"])').first();
        assert.equal(await row.locator('.admin-tag--new [aria-hidden]').textContent(), '✦ NEW');
        await row.getByRole('button', { name: 'Modifier la fiche' }).focus();
        assert.equal(await page.getByRole('tooltip').textContent(), 'Modifier la fiche');
        const actions = row.getByRole('button', { name: 'Autres actions' });
        await actions.focus();
        await page.keyboard.press('Enter');
        const openActions = row.locator('.admin-action-menu:popover-open');
        await openActions.waitFor();
        await page.keyboard.press('Tab');
        assert.ok(await openActions.evaluate((element) => element.contains(document.activeElement)));
        await page.keyboard.press('Escape');
        await openActions.waitFor({ state: 'hidden' });
        await page.setViewportSize({ width: 768, height: 950 });
        const card = page.locator('[data-record-card]').first();
        const summary = card.locator('summary');
        await summary.focus();
        await page.keyboard.press('Enter');
        await card.getByRole('button', { name: 'Historique des commandes' }).waitFor();
        await page.keyboard.press('Escape');
        assert.equal(await card.locator('details[open]').count(), 0);
        await page.setViewportSize({ width: 320, height: 820 });
        await summary.click();
        assert.ok(await card.getByRole('button', { name: 'Historique des commandes' }).isVisible());
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.keyboard.press('Escape');
        await page.setViewportSize({ width: 390, height: 844 });
        const toggle = page.locator('[data-admin-menu-toggle]');
        await toggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.keyboard.press('Escape');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        await toggle.click();
        await page.locator('[data-section=partners]').click();
        await page.locator('[data-partner-card]').first().waitFor();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        assert.deepEqual(errors, []);
        for (const [section, { samples, accessibility, zoom }] of Object.entries(results)) {
            assert.ok(samples.every(({ width, scroll }) => scroll <= width), section + ' sans débordement');
            assert.ok(samples.filter(({ width }) => width <= 820).every(({ mobileExtraSpace }) => mobileExtraSpace <= 2), section + ' sans espace vide sous le menu replié');
            assert.ok(samples.filter(({ width, grid }) => width >= 1280 && grid !== null).every(({ grid }) => grid === 4), section + ' à quatre colonnes');
            assert.deepEqual(accessibility.flatMap(({ violations }) => violations), [], section + ' axe');
            assert.ok(zoom.scroll <= 770, section + ' agrandissement 200 %');
        }
    }
} finally {
    if (browser) await browser.close();
    server.kill();
    closeSync(log);
    writeFileSync(path.join(scratch, 'results.json'), JSON.stringify({ before, results, editors, errors }, null, 2));
    console.log('Captures et mesures', scratch);
}
