import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const project = fileURLToPath(new URL('../', import.meta.url));
const requireTool = createRequire(new URL('../var/typo-tools/package.json', import.meta.url));
const { chromium } = requireTool('playwright-core');
const axe = requireTool.resolve('axe-core/axe.min.js');
const phase = process.argv[2] === 'before' ? 'before' : 'after';
const run = path.join(project, 'var', 'typography-' + phase + '-' + randomBytes(5).toString('hex'));
mkdirSync(run);
const browserPath = process.env.RELAIS_TEST_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const password = randomBytes(20).toString('hex');
const env = { ...process.env, APP_ENV: 'prod', APP_DEBUG: '0', APP_SECRET: randomBytes(32).toString('hex'),
    RELAIS_COMMERCE_DB: path.join(run, 'audit.sqlite'), RELAIS_MEDIA_DIR: path.join(run, 'media'), RELAIS_TEST_PASSWORD: password };
delete env.RELAIS_PUBLIC_ORIGIN;

const seed = spawnSync('php', ['-d', 'xdebug.mode=off'], { cwd: project, env, encoding: 'utf8', input: String.raw`<?php
require 'vendor/autoload.php';
$store = new App\Commerce\Store(getcwd());
$accounts = new App\Commerce\Accounts($store);
$password = getenv('RELAIS_TEST_PASSWORD');
$accounts->addAdmin('typo-admin@example.test', 'Administration de recette', $password);
$accounts->saveClient(['name'=>'Contact audit', 'company'=>'Établissement test', 'email'=>'typo-client@example.test', 'password'=>$password, 'margin'=>'20', 'enabled'=>true], null);
$accounts->registerClient(['ice'=>'000000000000027','name'=>'Contact ICE de recette','email'=>'ice-ui@example.test','password'=>$password,'confirmation'=>$password], ['company'=>'Établissement ICE de recette']);
$store->save('products','/produit/fixture-audit/', [
    'path'=>'/produit/fixture-audit/', 'name'=>'Équipement de vérification au libellé détaillé pour les établissements hospitaliers',
    'sku'=>'TEST-CATALOGUE-2026-LONGUE-REFERENCE', 'excerpt'=>'Article de recette isolé de la production.',
    'description'=>'<h1>Information complémentaire</h1><p>Données vérifiées par le scénario de test.</p>',
    'published'=>true, 'listed'=>true, 'categories'=>[], 'gallery'=>[], 'image'=>null,
    'availability'=>'available', 'features'=>'', 'cost_cents'=>12345,
]);
` });
assert.equal(seed.status, 0, seed.stdout + seed.stderr);

const listener = net.createServer();
await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const origin = 'http://127.0.0.1:' + port;
const log = openSync(path.join(run, 'server.log'), 'a');
const server = spawn('php', ['-d', 'xdebug.mode=off', '-d', 'variables_order=EGPCS', '-S', '127.0.0.1:' + port, '-t', 'public'], {
    cwd: project, env, windowsHide: true, stdio: ['ignore','ignore',log],
});
const widths = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560];
const auditAllPages = process.argv.includes('--all-pages');
const imported = JSON.parse(readFileSync(path.join(project, 'config/site-content.json'), 'utf8'));
const projectPath = Object.values(imported.documents).find((entry) => entry.kind === 'project').path;
const newsPath = Object.values(imported.documents).find((entry) => entry.kind === 'news').path;
const productPath = Object.keys(imported.products).find((url) => url.includes('lit-')) ?? Object.keys(imported.products)[0];
const cases = [
    ['accueil', '/'], ['catalogue', '/boutique/'], ['categorie', '/categorie-produit/mobilier-hospitalier/'],
    ['sous-categorie', '/categorie-produit/mobilier-hospitalier/lits/'], ['produit', productPath],
    ['produit-long', '/produit/fixture-audit/'], ['a-propos', '/a-propos/'], ['specialites', '/nos-specialites/'],
    ['actualites', imported.newsPath], ['article', newsPath], ['realisations', '/realisations/'], ['projet', projectPath],
    ['sav', '/service-apres-vente/'], ['contact', '/contact/'], ['connexion', '/compte/'], ['inscription', '/compte/inscription/'],
    ['introuvable', '/test-pleine-largeur-introuvable/', 404],
];
const results = { phase, origin, routes: {}, lighthouse: {}, errors: [] };
let browser;

const summarize = (records) => ({
    violations: records.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, any }) => ({
        selector: target.join(' '), detail: any.map(({ message, data }) => ({ message, data })),
    })) })),
    incomplete: records.incomplete.map(({ id, nodes }) => ({ id, count: nodes.length })),
});

async function sample(page, name) {
    const menu = name === 'mega-menu-ouvert' ? page.locator('.shop-universes details') : null;
    async function resize(width, height) {
        await page.setViewportSize({ width, height });
        if (menu) {
            await menu.evaluate(async (element) => {
                await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                element.open = true;
            });
        }
    }
    const samples = [];
    for (const width of widths) {
        await resize(width, 920);
        await page.evaluate(() => document.fonts.ready);
        samples.push(await page.evaluate(() => {
            const headings = Array.from(document.querySelectorAll('main h1, #admin-main h1'));
            const heading = headings[0];
            const style = heading && getComputedStyle(heading);
            return {
                width: innerWidth, documentWidth: document.documentElement.scrollWidth,
                headings: headings.length, title: heading?.textContent.trim(), font: style?.fontFamily,
                size: style?.fontSize, weight: style?.fontWeight, lineHeight: style?.lineHeight,
                overshoot: Array.from(document.querySelectorAll('main *, .admin-shell *, .shop-header *'))
                    .filter((element) => {
                        if (element.closest('.shop-nav-links,.shop-thumbnails,.admin-table-scroll,.admin-nav,.shop-detail-nav')) return false;
                        const rect = element.getBoundingClientRect();
                        return rect.width > 0 && rect.right > innerWidth + 1;
                    }).slice(0, 6).map((element) => element.classList[0] ?? element.localName),
            };
        }));
    }
    await resize(390, 900);
    if (auditAllPages || ['accueil','produit','mega-menu-ouvert','modale-admin'].includes(name)) {
        await page.screenshot({ path: path.join(run, name + '-390.png') });
    }
    if (auditAllPages || ['accueil', 'catalogue', 'produit-client', 'inscription', 'projet', 'panier-rempli', 'mega-menu-ouvert', 'modale-admin'].includes(name)) {
        await resize(1920, 1080);
        await page.screenshot({ path: path.join(run, name + '-1920.png') });
        await resize(390, 900);
    }
    await page.addScriptTag({ path: axe });
    const rules = { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } };
    const a11y = summarize(await page.evaluate((options) => window.axe.run(options), rules));
    const spacing = await page.addStyleTag({ content: 'body, body * { line-height:1.5!important; letter-spacing:.12em!important; word-spacing:.16em!important } p{margin-bottom:2em!important}' });
    const spacingWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    await spacing.evaluate((style) => style.remove());
    await resize(770, 1050);
    const zoom = await page.addStyleTag({ content: ':root { font-size:200% !important }' });
    const zoomWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    await zoom.evaluate((style) => style.remove());
    const seo = await page.evaluate(() => ({
        title: document.title,
        description: document.querySelector('meta[name=description]')?.content ?? '',
        canonical: document.querySelector('link[rel=canonical]')?.href ?? null,
        robots: document.querySelector('meta[name=robots]')?.content ?? null,
        schema: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((script) => JSON.parse(script.textContent)),
        imageWithoutAlt: document.querySelectorAll('img:not([alt])').length,
    }));
    results.routes[name] = { samples, a11y, spacingWidth, zoomWidth, seo };
    console.log(name, 'overflow=' + samples.filter((entry) => entry.documentWidth > entry.width).map((entry) => entry.width).join(','), 'axe=' + a11y.violations.map(({ id }) => id).join(','));
}

async function signIn(page, email, target) {
    await page.goto(origin + '/compte/?retour=' + encodeURIComponent(target));
    await page.locator('input[name=email]').fill(email);
    await page.locator('input[name=password]').fill(password);
    await page.locator('form.account-form button[type=submit]').click();
    await page.waitForURL(origin + target);
}

async function verifySeo(page) {
    return page.evaluate(async () => {
        const parser = new DOMParser();
        const fetchPublic = (url, options) => fetch(url, { credentials: 'omit', ...options });
        const read = async (url, options) => {
            const response = await fetchPublic(url, options);
            return { response, doc: parser.parseFromString(await response.text(), 'text/html') };
        };
        const xml = await fetchPublic('/sitemap.xml');
        if (!xml.ok) throw new Error('Sitemap en erreur HTTP ' + xml.status);
        const sitemap = parser.parseFromString(await xml.text(), 'application/xml');
        if (sitemap.querySelector('parsererror')) throw new Error('Sitemap XML incorrect');
        const locations = [...sitemap.getElementsByTagName('loc')].map((element) => element.textContent);
        const robots = await (await fetchPublic('/robots.txt')).text();
        if (!robots.includes('Sitemap: ' + location.origin + '/sitemap.xml') || /Disallow: \/[\r\n]/.test(robots)) {
            throw new Error('Règles robots de production incorrectes');
        }
        const failures = [];
        const titles = new Map();
        const descriptions = new Map();
        const links = new Set();
        const assets = new Set();
        const structured = new Set();
        const processPage = async (url) => {
            const { response, doc } = await read(url);
            const localPath = new URL(url).pathname;
            const description = doc.querySelector('meta[name=description]')?.content?.trim();
            if (!response.ok || response.redirected || doc.querySelectorAll('main h1').length !== 1 || doc.querySelectorAll('img:not([alt])').length > 0) {
                failures.push(['HTML, statut ou H1 incorrect', localPath, response.status, doc.querySelectorAll('main h1').length]);
            }
            if (response.headers.get('X-Robots-Tag')?.includes('noindex') || doc.querySelector('meta[name=robots]')) failures.push(['Noindex inattendu', localPath]);
            if (doc.querySelector('link[rel=canonical]')?.getAttribute('href') !== url) failures.push(['Canonique différente', localPath]);
            const title = doc.title.trim();
            if (!title || titles.has(title)) failures.push(['Titre manquant ou dupliqué', localPath, titles.get(title), title]);
            titles.set(title, localPath);
            if (!description || descriptions.has(description)) failures.push(['Description manquante ou dupliquée', localPath, descriptions.get(description)]);
            descriptions.set(description, localPath);
            let previous = 0;
            for (const heading of doc.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6)')) {
                const level = Number(heading.tagName[1]);
                if (level > previous + 1) failures.push(['Saut de niveau', localPath, heading.tagName, heading.textContent.trim().slice(0, 80)]);
                previous = level;
            }
            const script = doc.querySelector('script[type="application/ld+json"]');
            const data = script && JSON.parse(script.textContent);
            if (data?.['@context'] !== 'https://schema.org' || !Array.isArray(data?.['@graph'])) failures.push(['JSON-LD absent ou incorrect', localPath]);
            for (const record of data?.['@graph'] ?? []) {
                structured.add(record['@type']);
                if (record['@type'] === 'BreadcrumbList') {
                    const breadcrumbs = [...doc.querySelectorAll('.breadcrumbs li')].map((item) => item.textContent.trim().replace(/\s+/g, ' '));
                    const names = record.itemListElement.map((item) => item.name);
                    if (JSON.stringify(names) !== JSON.stringify(breadcrumbs) || record.itemListElement.some(({ position, item }, index) => position !== index + 1 || !item.startsWith(location.origin + '/'))) {
                        failures.push(['Fil d’Ariane JSON-LD différent du texte visible', localPath]);
                    }
                }
                if (record['@type'] === 'Product' && (!record.name || ['offers','aggregateRating','review','price','cost_cents'].some((key) => key in record))) {
                    failures.push(['Donnée produit manquante ou confidentielle', localPath]);
                }
                if (record['@type'] === 'Article' && (!record.headline || !/^\d{4}-\d{2}-\d{2}/.test(record.datePublished ?? ''))) {
                    failures.push(['Article sans titre ou date', localPath]);
                }
            }
            if (doc.querySelector('[data-professional-price]')) failures.push(['Prix visible sans session', localPath]);
            for (const link of doc.querySelectorAll('a[href^="/"]')) {
                const target = new URL(link.getAttribute('href'), url);
                if (target.origin === location.origin) {
                    links.add(target.searchParams.has('page') ? target.pathname + target.search : target.pathname);
                }
            }
            for (const element of doc.querySelectorAll('[src],[data-src],[poster],link[href],[srcset]')) {
                const sources = ['src','data-src','href','poster'].map((name) => element.getAttribute(name)).filter(Boolean);
                if (element.hasAttribute('srcset')) {
                    sources.push(...element.getAttribute('srcset').split(',').map((value) => value.trim().split(/\s+/)[0]));
                }
                for (const source of sources) {
                    if (source.startsWith('/assets/') || source.startsWith('/medias/')) assets.add(source);
                }
            }
        };
        for (let start = 0; start < locations.length; start += 12) {
            await Promise.all(locations.slice(start, start + 12).map(processPage));
        }
        for (const url of locations) links.delete(new URL(url).pathname);
        const checkPaths = async (paths, asset = false) => {
            const list = [...paths];
            for (let start = 0; start < list.length; start += 20) {
                await Promise.all(list.slice(start, start + 20).map(async (url) => {
                    const check = await fetchPublic(url, { method: 'HEAD' });
                    if (!check.ok) failures.push([asset ? 'Ressource introuvable' : 'Lien interne cassé', url, check.status]);
                }));
            }
        };
        await checkPaths(links);
        await checkPaths(assets, true);
        for (const [url, destination] of [['/accueil/', '/'], ['/shop/?page=2', '/boutique/?page=2'], ['/actualites/', '/category/actualites/'], ['/contact', '/contact/']]) {
            const response = await fetchPublic(url, { redirect: 'manual' });
            // Fetch masque le statut et l'emplacement d'une redirection manuelle.
            const end = await fetchPublic(url);
            if (response.type !== 'opaqueredirect' || end.url !== location.origin + destination) failures.push(['Redirection incorrecte', url, end.url]);
        }
        const pageTwo = await read('/boutique/?page=2');
        if (!pageTwo.response.ok || pageTwo.doc.querySelector('link[rel=canonical]')?.getAttribute('href') !== location.origin + '/boutique/?page=2') failures.push(['Pagination non canonique']);
        const search = await read('/boutique/?q=lit');
        if (!search.response.headers.get('X-Robots-Tag')?.includes('noindex') || search.doc.querySelector('link[rel=canonical]')) failures.push(['Recherche indexable ou canonique parasite']);
        for (const url of ['/compte/', '/compte/inscription/', '/panier/', '/admin/', '/admin/api/overview']) {
            const { response } = await read(url);
            if (!response.headers.get('X-Robots-Tag')?.includes('noindex')) failures.push(['Route privée sans noindex', url]);
            if (url.includes('/api/') && response.status !== 403) failures.push(['API privée exposée', url]);
        }
        for (const url of ['/cette-page-n-existe-pas/', '/boutique/?page=999999']) {
            if ((await fetchPublic(url)).status !== 404) failures.push(['Soft 404', url]);
        }
        return { urls: locations.length, locations, checkedLinks: links.size, checkedResources: assets.size, structured: [...structured], failures };
    });
}

async function verifyResponsivePages(browser, locations) {
    const session = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
    const breakpoints = [360, 390, 768, 1024, 1440, 1920];
    const routes = [...locations];
    const pages = {};
    try {
        await Promise.all(Array.from({ length: 4 }, async () => {
            const tab = await session.newPage();
            let location;
            while ((location = routes.shift())) {
                const response = await tab.goto(location, { waitUntil: 'domcontentloaded' });
                const status = response?.status();
                const samples = [];
                for (const width of breakpoints) {
                    await tab.setViewportSize({ width, height: 900 });
                    samples.push(await tab.evaluate(async () => {
                        await document.fonts.ready;
                        const root = document.documentElement;
                        const main = document.querySelector('main');
                        return { width: innerWidth, scroll: root.scrollWidth, headings: main?.querySelectorAll('h1').length ?? 0 };
                    }));
                }
                pages[new URL(location).pathname] = { status, samples };
            }
        }));
    } finally {
        await session.close();
    }
    const failures = Object.entries(pages).flatMap(([route, { status, samples }]) => {
        if (status !== 200) return [{ route, status }];
        return samples.filter(({ width, scroll, headings }) => scroll > width || headings !== 1).map((sample) => ({ route, ...sample }));
    });
    return { breakpoints, pages, failures };
}

try {
    for (let attempt = 0; attempt < 40; ++attempt) {
        if (await fetch(origin).then((res) => res.ok).catch(() => false)) break;
        await delay(150);
    }
    if (!process.argv.includes('--no-lighthouse')) {
        const lighthouse = path.join(project, 'var', 'typo-tools', 'node_modules', 'lighthouse', 'cli', 'index.js');
        for (const [name, route] of [['accueil', '/'], ['fiche', productPath]]) {
            const report = path.join(run, 'lighthouse-' + name + '.json');
            const args = [lighthouse, origin + route, '--quiet', '--output=json', '--output-path=' + report,
                '--only-categories=performance,accessibility,seo', '--chrome-flags=--headless=new --disable-background-networking'];
            const audit = spawnSync(process.execPath, args, { cwd: project, env: { ...env, CHROME_PATH: browserPath },
                encoding: 'utf8', timeout: 95_000, windowsHide: true });
            try {
                const lhr = JSON.parse(readFileSync(report, 'utf8'));
                results.lighthouse[name] = {
                    version: lhr.lighthouseVersion,
                    scores: Object.fromEntries(Object.entries(lhr.categories).map(([key, category]) => [key, Math.round(category.score * 100)])),
                    metrics: Object.fromEntries(['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time'].map((key) => [key, lhr.audits[key]?.numericValue])),
                };
                console.log('Lighthouse', name, results.lighthouse[name]);
            } catch {
                results.lighthouse[name] = { error: audit.error?.message || audit.stderr?.trim() || 'rapport absent' };
                console.log('Lighthouse', name, results.lighthouse[name].error);
            }
        }
    }
    browser = await chromium.launch({ executablePath: browserPath, headless: true });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (error) => results.errors.push(error.message));
    for (const [name, route, status = 200] of cases) {
        const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
        assert.equal(response.status(), status, route);
        await sample(page, name);
    }
    await page.goto(origin + '/');
    await page.keyboard.press('Tab');
    results.skipLink = await page.evaluate(() => document.activeElement?.getAttribute('href'));
    await page.keyboard.press('Enter');
    results.focusAfterSkip = await page.evaluate(() => document.activeElement?.id);
    await page.locator('.shop-universes summary').focus();
    await page.keyboard.press('Enter');
    results.keyboardMenuOpen = await page.locator('.shop-universes details').evaluate((node) => node.open);
    await sample(page, 'mega-menu-ouvert');
    await page.keyboard.press('Escape');
    results.keyboardMenuClosed = !(await page.locator('.shop-universes details').evaluate((node) => node.open));
    if (phase === 'after') {
        await page.goto(origin + '/compte/inscription/');
        await page.locator('#register-ice').fill('000000000000027');
        await page.locator('[data-ice-entry] button[type=submit]').click();
        await page.locator('[data-ice-error]').waitFor({ state: 'visible' });
        assert.match(await page.locator('[data-ice-error]').textContent(), /compte ou une demande existe déjà/i);
        assert.equal(await page.locator('[data-company-summary]').isVisible(), false);
        assert.equal(await page.locator('[data-register] input[name=email]').isVisible(), false);
        results.existingIceBlockedInBrowser = true;
        console.log('ICE déjà enregistré détecté dans le formulaire, sans ouverture de la création');
    }
    await signIn(page, 'typo-client@example.test', '/compte/');
    await sample(page, 'compte-actif');
    await page.goto(origin + '/panier/');
    await sample(page, 'panier');
    if (phase === 'after') {
        await page.goto(origin + '/produit/fixture-audit/');
        assert.equal(await page.locator('[data-professional-price]').count(), 1);
        await sample(page, 'produit-client');
        const schema = await page.locator('script[type="application/ld+json"]').textContent();
        assert.doesNotMatch(schema, /"offers"|"price"|"aggregateRating"|cost_cents|"margin"/);
        await page.locator('[data-basket-add] button[value=basket]').click();
        await page.locator('[data-basket-badge]:not([hidden])').waitFor();
        await page.goto(origin + '/panier/');
        await page.locator('[data-basket-line]').waitFor();
        await sample(page, 'panier-rempli');
        await page.setViewportSize({ width: 390, height: 900 });
        assert.equal(await page.getByRole('link', { name: 'Mon panier 1 article', exact: true }).count(), 1);
        const forbidden = await page.goto(origin + '/admin/');
        assert.equal(forbidden.status(), 403);
        assert.equal(await page.getByRole('heading', { name: 'Accès réservé' }).count(), 1);
        await sample(page, 'acces-refuse');
    }
    await context.clearCookies();
    await signIn(page, 'typo-admin@example.test', '/admin/');
    await page.locator('.admin-overview').waitFor();
    await sample(page, 'administration');
    await page.locator('[data-section=products]').click();
    await page.locator('[data-mode=edit]').first().waitFor();
    await page.locator('[data-mode=edit]').first().click();
    await page.locator('dialog[open]').waitFor();
    await sample(page, 'modale-admin');
    await page.keyboard.press('Escape');
    results.keyboardDialogClosed = (await page.locator('dialog[open]').count()) === 0;
    if (phase === 'after') {
        const saved = await page.evaluate(async () => fetch('/admin/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('[data-admin]').dataset.token },
            body: JSON.stringify({ group: 'Paramètres commerciaux', values: { prices_visible: '0' } }),
        }).then((response) => response.ok));
        assert.ok(saved);
        const disabledPrice = await page.goto(origin + '/produit/fixture-audit/');
        assert.equal(await page.locator('[data-professional-price]').count(), 0);
        assert.doesNotMatch(await disabledPrice.text(), /"offers"|"price"|123,45|cost_cents/);
        results.pricePrivacy = true;
        const { locations, ...seo } = await verifySeo(page);
        results.seo = seo;
        console.log('SEO', results.seo);
        if (auditAllPages) {
            results.publicResponsive = await verifyResponsivePages(browser, locations);
            console.log('Pages publiques en navigateur', Object.keys(results.publicResponsive.pages).length, 'Anomalies', results.publicResponsive.failures.length);
        }
    }

    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await noJs.newPage();
    await staticPage.goto(origin + '/#experience');
    results.assemblyStatic = await staticPage.locator('.assembly-static').innerText();
    if (phase === 'after') {
        assert.ok(await staticPage.locator('.hero-poster').evaluate((image) => image.complete && image.naturalWidth > 0));
        await page.goto(origin + '/');
        await delay(1400);
        const video = page.locator('.hero-video');
        const control = page.locator('[data-hero-video-control]');
        assert.equal(await video.getAttribute('src'), null);
        await control.click();
        await video.waitFor({ state: 'visible' });
        await control.click();
        assert.ok(await video.evaluate((element) => element.paused));
        const standardMotion = await browser.newContext({ reducedMotion: 'no-preference' });
        const animatedPage = await standardMotion.newPage();
        await animatedPage.goto(origin + '/');
        await animatedPage.locator('.hero-video').waitFor({ state: 'visible' });
        assert.ok(await animatedPage.locator('.hero-video').evaluate((element) => !element.paused));
        await standardMotion.close();
        results.heroVideoAccessible = true;
    }
    await noJs.close();
} finally {
    if (browser) await browser.close();
    server.kill();
    closeSync(log);
    writeFileSync(path.join(run, 'results.json'), JSON.stringify(results, null, 2));
    console.log('Résultats', run);
}

if (phase === 'after') {
    assert.deepEqual(results.errors, []);
    for (const [name, route] of Object.entries(results.routes)) {
        assert.ok(route.samples.every(({ width, documentWidth, headings }) => documentWidth <= width && headings === 1), 'Reflow et H1 ' + name);
        assert.equal(route.spacingWidth, 390, 'Espacements personnalisés ' + name);
        assert.equal(route.zoomWidth, 770, 'Zoom 200 % ' + name);
        assert.deepEqual(route.a11y.violations, [], 'Analyse axe ' + name);
    }
    assert.ok(results.keyboardMenuOpen && results.keyboardMenuClosed && results.keyboardDialogClosed);
    assert.equal(results.skipLink, '#contenu');
    assert.equal(results.focusAfterSkip, 'contenu');
    assert.ok(results.assemblyStatic.includes('configuration'));
    assert.deepEqual(results.seo.failures, []);
    if (auditAllPages) assert.deepEqual(results.publicResponsive.failures, []);
}
