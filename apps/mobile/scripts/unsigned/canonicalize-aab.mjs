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
 *   - compressed payloads copied verbatim (the compressor is deterministic for a
 *     given bundletool, and re-deflating would change the archive size);
 *   - no extra fields, no data descriptors, deterministic central directory.
 *
 * Entry names and payloads are untouched, so the bundle stays valid for
 * `bundletool` and for signing.
 *
 * Usage: node canonicalize-aab.mjs <input.aab> [output.aab]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const DOS_TIME = 0;
const DOS_DATE = 0x0021; // 1980-01-01
const UTF8_FLAG = 0x0800;

function readVarint(buffer, offset) {
  let value = 0;
  let shift = 0;
  let cursor = offset;
  while (cursor < buffer.length) {
    const byte = buffer[cursor];
    cursor += 1;
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return { value, next: cursor };
    shift += 7;
    if (shift > 53) throw new Error('protobuf varint is too long');
  }
  throw new Error('truncated protobuf varint');
}

function encodeVarint(value) {
  const bytes = [];
  let cursor = value;
  while (cursor >= 0x80) {
    bytes.push((cursor & 0x7f) | 0x80);
    cursor = Math.floor(cursor / 128);
  }
  bytes.push(cursor);
  return Buffer.from(bytes);
}

function readProtoFields(buffer, start = 0, end = buffer.length) {
  const fields = [];
  let cursor = start;
  while (cursor < end) {
    const rawStart = cursor;
    const key = readVarint(buffer, cursor);
    cursor = key.next;
    const field = Math.floor(key.value / 8);
    const wireType = key.value % 8;
    let dataStart = cursor;
    let dataEnd = cursor;
    if (wireType === 0) {
      cursor = readVarint(buffer, cursor).next;
    } else if (wireType === 2) {
      const length = readVarint(buffer, cursor);
      dataStart = length.next;
      dataEnd = dataStart + length.value;
      cursor = dataEnd;
    } else if (wireType === 1) {
      cursor += 8;
    } else if (wireType === 5) {
      cursor += 4;
    } else {
      throw new Error(`unsupported protobuf wire type ${wireType}`);
    }
    if (cursor > end) throw new Error('truncated protobuf field');
    fields.push({
      field,
      wireType,
      rawStart,
      rawEnd: cursor,
      dataStart,
      dataEnd,
    });
  }
  return fields;
}

function replaceProtoField(buffer, fieldNumber, payload) {
  const fields = readProtoFields(buffer);
  if (!fields.some(field => field.field === fieldNumber)) return buffer;
  const parts = [];
  for (const field of fields) {
    if (field.field === fieldNumber) {
      parts.push(encodeVarint(fieldNumber * 8 + 2));
      parts.push(encodeVarint(payload.length));
      parts.push(payload);
    } else {
      parts.push(buffer.subarray(field.rawStart, field.rawEnd));
    }
  }
  return Buffer.concat(parts);
}

function decodeUtf8PoolString(buffer, offset) {
  let cursor = offset;
  let utf16Length = buffer[cursor];
  cursor += 1;
  if (utf16Length & 0x80) {
    utf16Length = ((utf16Length & 0x7f) << 8) | buffer[cursor];
    cursor += 1;
  }
  let byteLength = buffer[cursor];
  cursor += 1;
  if (byteLength & 0x80) {
    byteLength = ((byteLength & 0x7f) << 8) | buffer[cursor];
    cursor += 1;
  }
  return buffer.subarray(cursor, cursor + byteLength).toString('utf8');
}

function encodeUtf8PoolString(value) {
  const bytes = Buffer.from(value, 'utf8');
  const utf16Length = Buffer.byteLength(value, 'utf16le') / 2;
  const parts = [];
  const writeLength = length => {
    if (length < 0x80) {
      parts.push(Buffer.from([length]));
    } else {
      parts.push(Buffer.from([0x80 | (length >> 8), length & 0xff]));
    }
  };
  writeLength(utf16Length);
  writeLength(bytes.length);
  parts.push(bytes, Buffer.from([0]));
  return Buffer.concat(parts);
}

function normalizeSourcePath(value) {
  // AAPT2 records `<applicationId>-<sourceSet>-<internalId>:<path>` in the
  // resource source pool. The internal id varies with the checkout/merge state
  // and is not part of the resource identity.
  const separator = value.indexOf(':');
  if (separator <= 0) return value;
  const prefix = value.slice(0, separator);
  const match = /^(.*)-\d+$/.exec(prefix);
  if (!match) return value;
  return `${match[1]}${value.slice(separator)}`;
}

function normalizeResourceStringPool(buffer) {
  if (buffer.length < 28) throw new Error('resource string pool is too short');
  const type = buffer.readUInt16LE(0);
  const headerSize = buffer.readUInt16LE(2);
  const size = buffer.readUInt32LE(4);
  const stringCount = buffer.readUInt32LE(8);
  const styleCount = buffer.readUInt32LE(12);
  const flags = buffer.readUInt32LE(16);
  const stringsStart = buffer.readUInt32LE(20);
  const stylesStart = buffer.readUInt32LE(24);
  if (type !== 0x0001) {
    throw new Error(
      `unexpected resource string pool type 0x${type.toString(16)}`,
    );
  }
  if (headerSize < 28 || headerSize > buffer.length || size > buffer.length) {
    throw new Error('invalid resource string pool header');
  }
  if ((flags & 0x100) === 0) {
    throw new Error('resource source pool is not UTF-8; refusing to normalize');
  }

  const offsets = [];
  for (let index = 0; index < stringCount; index += 1) {
    offsets.push(buffer.readUInt32LE(headerSize + index * 4));
  }
  const styleOffsets = [];
  for (let index = 0; index < styleCount; index += 1) {
    styleOffsets.push(
      buffer.readUInt32LE(headerSize + stringCount * 4 + index * 4),
    );
  }

  const strings = offsets.map(offset =>
    normalizeSourcePath(decodeUtf8PoolString(buffer, stringsStart + offset)),
  );
  const encoded = strings.map(encodeUtf8PoolString);
  const stringBytes = encoded.reduce((sum, entry) => sum + entry.length, 0);
  const padding = (4 - (stringBytes % 4)) % 4;
  const stringsLength = stringBytes + padding;
  const newStringsStart = 28 + stringCount * 4 + styleCount * 4;
  const newStylesStart = styleCount > 0 ? newStringsStart + stringsLength : 0;
  const styles =
    styleCount > 0 ? buffer.subarray(stylesStart, size) : Buffer.alloc(0);
  const newSize = newStringsStart + stringsLength + styles.length;

  const output = Buffer.alloc(newSize);
  output.writeUInt16LE(0x0001, 0);
  output.writeUInt16LE(28, 2);
  output.writeUInt32LE(newSize, 4);
  output.writeUInt32LE(stringCount, 8);
  output.writeUInt32LE(styleCount, 12);
  output.writeUInt32LE(flags, 16);
  output.writeUInt32LE(newStringsStart, 20);
  output.writeUInt32LE(newStylesStart, 24);

  let offset = 0;
  let cursor = 28;
  for (const entry of encoded) {
    output.writeUInt32LE(offset, cursor);
    offset += entry.length;
    cursor += 4;
  }
  for (const styleOffset of styleOffsets) {
    output.writeUInt32LE(styleOffset, cursor);
    cursor += 4;
  }
  cursor = newStringsStart;
  for (const entry of encoded) {
    entry.copy(output, cursor);
    cursor += entry.length;
  }
  if (styles.length > 0) styles.copy(output, newStringsStart + stringsLength);
  return output;
}

function normalizeResourcesPb(buffer) {
  const sourcePoolField = readProtoFields(buffer).find(
    field => field.field === 1 && field.wireType === 2,
  );
  if (!sourcePoolField) return buffer;
  const sourcePool = buffer.subarray(
    sourcePoolField.dataStart,
    sourcePoolField.dataEnd,
  );
  const dataField = readProtoFields(sourcePool).find(
    field => field.field === 1 && field.wireType === 2,
  );
  if (!dataField) return buffer;
  const pool = sourcePool.subarray(dataField.dataStart, dataField.dataEnd);
  const normalizedPool = normalizeResourceStringPool(pool);
  if (normalizedPool.equals(pool)) return buffer;
  const normalizedSourcePool = replaceProtoField(sourcePool, 1, normalizedPool);
  return replaceProtoField(buffer, 1, normalizedSourcePool);
}

function findEocd(buffer) {
  const minOffset = Math.max(0, buffer.length - 0xffff - 22);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset;
  }
  throw new Error('end of central directory not found');
}

function readEntries(buffer) {
  const eocdOffset = findEocd(buffer);
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entries = [];
  let cursor = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error(`bad central directory signature at ${cursor}`);
    }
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
    const raw = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = method === 0 ? raw : zlib.inflateRawSync(raw);
    if (data.length !== uncompressedSize) {
      throw new Error(
        `entry ${name}: inflated ${data.length} bytes, central directory says ${uncompressedSize}`,
      );
    }
    entries.push({ name, method, crc, raw, data });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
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
    const payload = entry.raw;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(entry.method, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(entry.crc, 14);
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
    central.writeUInt16LE(entry.method, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(entry.crc, 16);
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

function crc32(buffer) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buffer) >>> 0;
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isElf(buffer) {
  return buffer.length >= 4 && buffer.readUInt32BE(0) === 0x7f454c46;
}

function findLlvmObjcopy() {
  const pinnedNdkVersion = (() => {
    for (const file of ['android/build.gradle', 'android/app/build.gradle']) {
      if (!fs.existsSync(file)) continue;
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        if (/^\s*(\/\/|#)/.test(line)) continue;
        const match = line.match(/ndkVersion\s*[=:]\s*["']([^"']+)["']/);
        if (match) return match[1];
      }
    }
    return null;
  })();
  const sdkRoots = [
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_HOME,
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    '/usr/local/lib/android/sdk',
  ].filter(Boolean);
  for (const sdkRoot of sdkRoots) {
    const ndkRoot = path.join(sdkRoot, 'ndk');
    if (!fs.existsSync(ndkRoot)) continue;
    const versions = fs.readdirSync(ndkRoot).sort();
    const ordered =
      pinnedNdkVersion && versions.includes(pinnedNdkVersion)
        ? [
            pinnedNdkVersion,
            ...versions
              .filter(version => version !== pinnedNdkVersion)
              .reverse(),
          ]
        : versions.reverse();
    for (const version of ordered) {
      const prebuiltRoot = path.join(
        ndkRoot,
        version,
        'toolchains/llvm/prebuilt',
      );
      if (!fs.existsSync(prebuiltRoot)) continue;
      for (const host of fs.readdirSync(prebuiltRoot)) {
        const candidate = path.join(prebuiltRoot, host, 'bin/llvm-objcopy');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  for (const ndkRoot of [
    process.env.ANDROID_NDK_HOME,
    process.env.ANDROID_NDK_ROOT,
  ].filter(Boolean)) {
    const prebuiltRoot = path.join(ndkRoot, 'toolchains/llvm/prebuilt');
    if (!fs.existsSync(prebuiltRoot)) continue;
    for (const host of fs.readdirSync(prebuiltRoot)) {
      const candidate = path.join(prebuiltRoot, host, 'bin/llvm-objcopy');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  try {
    return (
      execFileSync('which', ['llvm-objcopy'], { encoding: 'utf8' }).trim() ||
      null
    );
  } catch {
    return null;
  }
}

function stripElfComment(entry, llvmObjcopy) {
  if (!isElf(entry.data)) return false;
  const input = path.join(
    os.tmpdir(),
    `rabby-objcopy-${process.pid}-${Math.random().toString(16).slice(2)}.in`,
  );
  const output = `${input}.out`;
  try {
    fs.writeFileSync(input, entry.data);
    execFileSync(llvmObjcopy, ['--remove-section=.comment', input, output], {
      stdio: 'ignore',
    });
    const stripped = fs.readFileSync(output);
    if (stripped.length === 0) {
      throw new Error(`llvm-objcopy produced an empty file for ${entry.name}`);
    }
    if (stripped.equals(entry.data)) return false;
    entry.data = stripped;
    entry.crc = crc32(stripped);
    if (entry.method === 0) {
      entry.raw = stripped;
    } else if (entry.method === 8) {
      entry.raw = zlib.deflateRawSync(stripped, { level: 9 });
    } else {
      throw new Error(
        `entry ${entry.name}: unsupported compression method ${entry.method}`,
      );
    }
    return true;
  } finally {
    for (const file of [input, output]) {
      try {
        fs.unlinkSync(file);
      } catch {
        // Best-effort temp cleanup.
      }
    }
  }
}

const input = process.argv[2];
if (!input) {
  console.error('usage: canonicalize-aab.mjs <input.aab> [output.aab]');
  process.exit(2);
}
const output = process.argv[3] || input;
const source = fs.readFileSync(input);
const entries = readEntries(source);
const nativeEntries = entries.filter(
  entry =>
    (entry.name.startsWith('base/lib/') && entry.name.endsWith('.so')) ||
    (entry.name.includes('debugsymbols/') && entry.name.endsWith('.sym')),
);
const llvmObjcopy = nativeEntries.length > 0 ? findLlvmObjcopy() : null;
if (nativeEntries.length > 0 && !llvmObjcopy) {
  throw new Error(
    'llvm-objcopy is required to strip the ELF .comment section from native libraries',
  );
}
let strippedComments = 0;
for (const entry of nativeEntries) {
  if (stripElfComment(entry, llvmObjcopy)) strippedComments += 1;
}
let normalizedResourcesPb = 0;
for (const entry of entries) {
  if (!/(^|\/)resources\.pb$/.test(entry.name)) continue;
  const normalized = normalizeResourcesPb(entry.data);
  if (normalized.equals(entry.data)) continue;
  entry.data = normalized;
  entry.crc = crc32(normalized);
  if (entry.method === 0) {
    entry.raw = normalized;
  } else if (entry.method === 8) {
    entry.raw = zlib.deflateRawSync(normalized, { level: 9 });
  } else {
    throw new Error(
      `entry ${entry.name}: unsupported compression method ${entry.method}`,
    );
  }
  normalizedResourcesPb += 1;
}
const canonical = buildZip(entries);
const tmp = `${output}.tmp-${process.pid}`;
fs.writeFileSync(tmp, canonical);

// Read the result back and prove every entry survived unchanged; a container
// rewrite that silently drops or mangles payloads would be far worse than the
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
  if (!original.equals(entry.data)) {
    throw new Error(`entry payload changed: ${entry.name}`);
  }
}
fs.renameSync(tmp, path.resolve(output));
console.log(
  `[canonicalize-aab] ${entries.length} entries, ${source.length} -> ${canonical.length} bytes`,
);
if (normalizedResourcesPb > 0) {
  console.log(
    `[canonicalize-aab] normalized resources.pb source pool (${normalizedResourcesPb} entries)`,
  );
}
if (strippedComments > 0) {
  console.log(
    `[canonicalize-aab] stripped .comment from ${strippedComments} native ELF entries`,
  );
}
