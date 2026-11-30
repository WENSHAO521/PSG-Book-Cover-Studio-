#!/usr/bin/env node
// Explicit maintainer-only staging: never invoked by build or browser rendering.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [idText, destination] = process.argv.slice(2);
const id = Number(idText);
if (!/^[1-9][0-9]*$/.test(idText ?? '') || !Number.isSafeInteger(id) || !destination) {
  throw new Error('Usage: node scripts/prepare-editorial-artwork.mjs OBJECT_ID REVIEW_DIRECTORY');
}
const api = 'https://collectionapi.metmuseum.org/public/collection/v1/objects/' + id;
const response = await fetch(api, { redirect: 'error', signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error('Museum metadata unavailable: HTTP ' + response.status);
const object = await response.json();
if (object.objectID !== id || object.isPublicDomain !== true || !object.primaryImage) {
  throw new Error('Object has no verified public-domain primary image');
}
const url = new URL(object.primaryImage);
if (url.protocol !== 'https:' || url.hostname !== 'images.metmuseum.org' || url.port || url.username || url.password) {
  throw new Error('Unexpected image origin');
}
const image = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(90000) });
if (!image.ok || !/^image\/jpeg(?:;|$)/i.test(image.headers.get('content-type') ?? '')) {
  throw new Error('Expected a full-resolution JPEG');
}
const limit = 48 * 1024 * 1024;
if (Number(image.headers.get('content-length')) > limit || !image.body) throw new Error('Image exceeds staging limit');
const reader = image.body.getReader();
let total = 0;
const chunks = [];
for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  total += value.byteLength;
  if (total > limit) { await reader.cancel(); throw new Error('Image exceeds staging limit'); }
  chunks.push(Buffer.from(value));
}
const bytes = Buffer.concat(chunks);
function jpegSize(data) {
  if (data.readUInt16BE(0) !== 0xffd8) throw new Error('Not a JPEG');
  for (let pos = 2; pos + 4 <= data.length;) {
    if (data[pos++] !== 0xff) throw new Error('Invalid JPEG marker');
    while (data[pos] === 0xff) pos++;
    const marker = data[pos++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > data.length) break;
    const len = data.readUInt16BE(pos);
    if (len < 2 || pos + len > data.length) throw new Error('Invalid JPEG segment');
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && len >= 8) {
      const height = data.readUInt16BE(pos + 3), width = data.readUInt16BE(pos + 5);
      if (!width || !height) throw new Error('Invalid JPEG dimensions');
      return { width, height };
    }
    pos += len;
  }
  throw new Error('No JPEG size marker');
}
const dimensions = jpegSize(bytes);
const metadata = {
  objectId: id, sourcePage: 'https://www.metmuseum.org/art/collection/search/' + id,
  imageUrl: url.href, rights: 'CC0-1.0', isPublicDomain: true,
  ...dimensions, sha256: createHash('sha256').update(bytes).digest('hex'),
  visuallyReviewed: false, title: object.title, artist: object.artistDisplayName,
  creditLine: object.creditLine, accessionNumber: object.accessionNumber,
  fetchedAt: new Date().toISOString(),
};
const dir = resolve(destination);
await mkdir(dir, { recursive: true });
// Never overwrite an earlier reviewed or staged file.
await writeFile(join(dir, 'met-' + id + '.jpg'), bytes, { flag: 'wx' });
await writeFile(join(dir, 'met-' + id + '.json'), JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
console.log('Staged for visual review:', dimensions, metadata.sha256);
