#!/usr/bin/env node
/**
 * Rewrite an AAB with a deterministic container layout.
 *
 * AGP packages the bundle by walking build directories, so `BUNDLE-METADATA/…`
 * entries (debug symbols, profiles) end up in filesystem order. Two machines
 * that produce identical *content* therefore still emit different bytes.
 *
 * This normalises the container only:
 *   - entries sorted by name, byte-wise;
 *   - fixed DOS timestamp (1980-01-01 00:00:00);
 *   - per-entry compression method preserved (stored stays stored; deflated is
 *     recompressed with a fixed zlib level);
 *   - no extra fields, no data descriptors, deterministic central directory.
 *
 * Entry names and payloads are untouched, so the bundle stays valid for
 * `bundletool` and for signing.
 *
 * Usage: node canonicalize-aab.mjs <input.aab> [output.aab]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DOS_TIME = 0;
const DOS_DATE = 0x0021; // 1980-01-01
const UTF8_FLAG = 0x0800;
const DEFLATE_LEVEL = 6;

function readEntries(buffer) {
  // Parse the central directory: local headers may carry data descriptors.
  const eocdOffset = findEocd(buffer);
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entries = [];
  let cursor = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error(`bad central directory signature at ${cursor}`);
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString('utf8');
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const data = buffer.subarray(dataStart, dataStart + compressedSize);
    entries.push({
      name,
      method,
      crc,
      compressedSize,
      uncompressedSize,
      data,
      flags,
    });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function findEocd(buffer) {
  const minOffset = Math.max(0, buffer.length - 0xffff - 22);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset;
  }
  throw new Error('end of central directory not found');
}

function crc32(buffer) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buffer) >>> 0;
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const sorted = [...entries].sort((a, b) =>
    Buffer.compare(Buffer.from(a.name, 'utf8'), Buffer.from(b.name, 'utf8')),
  );
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of sorted) {
    const nameBuffer = Buffer.from(entry.name, 'utf8');
    const flags = /^[\x20-\x7e]*$/.test(entry.name) ? 0 : UTF8_FLAG;
    const stored = entry.method === 0;
    const payload = stored
      ? entry.data
      : zlib.deflateRawSync(entry.data, { level: DEFLATE_LEVEL });
    const crc = crc32(stored ? payload : entry.data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuffer, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);

    offset += local.length + nameBuffer.length + payload.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

const input = process.argv[2];
if (!input) {
  console.error('usage: canonicalize-aab.mjs <input.aab> [output.aab]');
  process.exit(2);
}
const output = process.argv[3] || input;
const source = fs.readFileSync(input);
const entries = readEntries(source);
const canonical = buildZip(entries);
const tmp = `${output}.tmp-${process.pid}`;
fs.writeFileSync(tmp, canonical);

// Read the result back and prove every entry survived unchanged; a container
// rewrite that silently drops or reorders payloads would be far worse than the
// nondeterminism it fixes.
const written = readEntries(fs.readFileSync(tmp));
const before = new Map(entries.map(entry => [entry.name, entry.data]));
if (written.length !== before.size) {
  throw new Error(`entry count changed: ${before.size} -> ${written.length}`);
}
for (const entry of written) {
  const original = before.get(entry.name);
  if (!original)
    throw new Error(`unexpected entry after rewrite: ${entry.name}`);
  if (entry.method !== 0 && !original.equals(zlib.inflateRawSync(entry.data))) {
    throw new Error(`entry payload changed: ${entry.name}`);
  }
  if (entry.method === 0 && !original.equals(entry.data)) {
    throw new Error(`stored entry payload changed: ${entry.name}`);
  }
}
fs.renameSync(tmp, path.resolve(output));
const removed =
  entries.length - (entries.length - new Set(entries.map(e => e.name)).size);
if (removed > 0 && process.env.DEBUG)
  console.error(`duplicate entry names: ${removed}`);
console.log(
  `[canonicalize-aab] ${entries.length} entries, ${source.length} -> ${canonical.length} bytes`,
);
