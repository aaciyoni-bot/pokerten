'use strict';
// An iPhone-only web hotfix keeps the exact Android manifest and ZIP already
// on Hosting. Refuse a changed manifest before publishing either site.
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {runtime} = require('./mobile-update-source.json');
const {version} = require('../assets/release.json');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function read(url) {
  const r = await fetch(url, {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(90000)});
  if (!r.ok) throw new Error('Could not read the published Android update: ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}
async function restore(expectedHash) {
  const directory = 'mobile-updates/' + runtime;
  const origin = 'https://pokerten.web.app/';
  const raw = await read(origin + directory + '/latest.json');
  if (sha256(raw) !== expectedHash) throw new Error('Published Android manifest changed');
  const manifest = JSON.parse(raw);
  const url = new URL(manifest.url);
  if (manifest.runtime !== runtime || !manifest.version.startsWith('0.' + version + '.') ||
      url.href !== 'https://pokerten.com/' + directory + '/' + path.posix.basename(url.pathname) ||
      !url.pathname.endsWith('.zip')) throw new Error('Incompatible Android release');
  const bytes = await read(new URL(url.pathname, origin));
  if (bytes.length !== manifest.size || sha256(bytes) !== manifest.checksum) throw new Error('Android archive mismatch');
  await fs.mkdir(directory, {recursive:true});
  await fs.writeFile(path.join(directory, path.posix.basename(url.pathname)), bytes);
  await fs.writeFile(path.join(directory, 'latest.json'), raw);
  console.log('Preserved published Android ' + manifest.version + ' (' + manifest.checksum + ')');
}
restore(process.argv[2]).catch(error => {console.error(error.message); process.exitCode = 1;});
