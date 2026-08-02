// Minimal ZIP reader — just enough to pull named entries out of an .xlsx
// (an xlsx is a ZIP of XML parts). Kept in-repo so importing a spreadsheet
// doesn't pull a third-party archive/spreadsheet dependency into the tool.
import { inflateRawSync } from 'node:zlib';

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const EOCD_MIN_SIZE = 22;

function findEndOfCentralDirectory(buf) {
  // The EOCD is last, but a trailing comment can push it back up to 64KB.
  const earliest = Math.max(0, buf.length - EOCD_MIN_SIZE - 0xffff);
  for (let i = buf.length - EOCD_MIN_SIZE; i >= earliest; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i;
  }
  return -1;
}

/**
 * Read every entry of a ZIP archive.
 * @param {Buffer} buf
 * @returns {Map<string, Buffer>} entry name -> uncompressed bytes
 */
export function readZipEntries(buf) {
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) throw new Error('Not a valid .xlsx file (no ZIP end-of-central-directory record)');

  const entryCount = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  if (offset === 0xffffffff || entryCount === 0xffff) {
    throw new Error('ZIP64 spreadsheets are not supported — re-save the file as .csv');
  }

  const entries = new Map();
  for (let i = 0; i < entryCount; i++) {
    if (buf.readUInt32LE(offset) !== CENTRAL_SIG) break;

    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLen);

    // The central directory's extra/name lengths differ from the local header's,
    // so the data start has to be computed from the local header itself.
    if (buf.readUInt32LE(localOffset) === LOCAL_SIG) {
      const localNameLen = buf.readUInt16LE(localOffset + 26);
      const localExtraLen = buf.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLen + localExtraLen;
      const raw = buf.subarray(start, start + compressedSize);
      if (method === 0) entries.set(name, Buffer.from(raw));
      else if (method === 8) entries.set(name, inflateRawSync(raw));
      // Any other compression method (bzip2, lzma, …) is left out rather than
      // guessed at; a missing part surfaces as a clear error further up.
    }

    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
