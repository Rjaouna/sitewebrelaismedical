import { readFile, readdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const destination = '../../assets/lib/tiptap/';
const { metafile } = await build({
    entryPoints: ['editor.mjs'],
    outfile: destination + 'editor.js',
    bundle: true,
    format: 'esm',
    minify: true,
    legalComments: 'eof',
    metafile: true,
});

const dependencies = new Set(Object.keys(metafile.inputs).flatMap((file) => {
    const match = file.match(/^(.*?node_modules\/(?:@[^/]+\/)?[^/]+)\//);
    return match ? [match[1]] : [];
}));
const notices = await Promise.all([...dependencies].sort().map(async (directory) => {
    const { name, version } = JSON.parse(await readFile(`${directory}/package.json`, 'utf8'));
    const license = (await readdir(directory)).find((file) => /^licen[cs]e(?:\.[a-z]+)?$/i.test(file));
    if (!license) throw new Error(`Licence absente pour ${name}`);
    return `${name} ${version}\n\n${(await readFile(`${directory}/${license}`, 'utf8')).trim()}`;
}));
await writeFile(destination + 'LICENSES.txt', notices.join('\n\n---\n\n') + '\n');
