import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { buildWeb as bundleNative } from './native-bundle.mjs';
export { nativeHtml, nativeFirebaseSource, replaceOnce } from './native-bundle.mjs';

const require = createRequire(import.meta.url);
const { englishEntry } = require('../../scripts/locales/english.cjs');
const { version } = require('../../assets/release.json');

export async function buildWeb() {
  await bundleNative();
  const entry = new URL('../www/index.html', import.meta.url);
  const html = englishEntry(await readFile(entry,'utf8'), version);
  const stylesheet = 'assets/css/poker-seat-hand-' + version + '.css';
  await copyFile(new URL('../src/poker-seat-hand.css', import.meta.url), new URL(stylesheet, entry));
  await writeFile(entry, html.replace('</head>', '<link rel="stylesheet" href="' + stylesheet + '"></head>'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildWeb();
