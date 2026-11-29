import { readFile, writeFile } from 'node:fs/promises';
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
  await writeFile(entry,html);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildWeb();
