import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const requireTool = createRequire(new URL('../var/typo-tools/package.json', import.meta.url));
const { PurgeCSS } = requireTool('purgecss');

async function templates(directory) {
    const files = await readdir(path.join(root, directory), { withFileTypes: true });
    const nested = await Promise.all(files.map((entry) =>
        entry.isDirectory() ? templates(directory + '/' + entry.name) : [directory + '/' + entry.name]
    ));
    return nested.flat();
}

const paths = ['templates/base.html.twig', 'templates/admin/setup.html.twig', 'assets/app.js', 'assets/commerce.js', 'config/site-content.json',
    ...await templates('templates/site'), ...await templates('templates/commerce')];
const content = await Promise.all(paths.map(async (file) => ({
    raw: await readFile(path.join(root, file), 'utf8'),
    extension: path.extname(file).slice(1),
})));
const source = await readFile(path.join(root, 'assets/lib/bootstrap/bootstrap.min.css'), 'utf8');
const result = await new PurgeCSS().purge({
    content,
    css: [{ raw: source }],
    safelist: { standard: ['visually-hidden', 'visually-hidden-focusable', 'disabled', 'active'] },
});
const output = result[0].css.replace(/\/\*# sourceMappingURL=[^*]+\*\//, '');
await writeFile(path.join(root, 'assets/lib/bootstrap/bootstrap.site.min.css'), output);
console.log('Bootstrap vitrine', Buffer.byteLength(output), 'octets');
