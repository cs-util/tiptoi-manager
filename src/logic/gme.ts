/**
 * Recognizes tiptoi .gme files. Layout after tttool's GME-Format.md
 * (github.com/entropia/tip-toi-reveng): all values little-endian, the pen checks
 * the magic value 0x238b at offset 0x08 and the product id at 0x14 when it loads
 * a file. The last 4 bytes are an additive checksum over all bytes before them.
 */
export const GME_MAGIC = 0x238b;
/** Bytes to read from the start of a file for readHeader. */
export const GME_HEADER_BYTES = 0x60;

export const readHeader = (bytes: Uint8Array): { productId: number } | null => {
  if (bytes.length < 0x18) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0x08, true) !== GME_MAGIC) return null;
  return { productId: view.getUint32(0x14, true) };
};

/** True if the last 4 bytes equal the sum (mod 2^32) of all bytes before them. */
export const verifyChecksum = async (
  chunks: Iterable<Uint8Array> | AsyncIterable<Uint8Array>
): Promise<boolean> => {
  let sum = 0;
  let total = 0;
  const tail = new Uint8Array(4);
  for await (const chunk of chunks) {
    let chunkSum = 0;
    for (let i = 0; i < chunk.length; i++) chunkSum += chunk[i];
    sum = (sum + chunkSum) % 0x100000000;
    // keep the last 4 bytes seen so far
    if (chunk.length >= 4) {
      tail.set(chunk.subarray(chunk.length - 4));
    } else {
      tail.copyWithin(0, chunk.length);
      tail.set(chunk, 4 - chunk.length);
    }
    total += chunk.length;
  }
  if (total < 8) return false;
  const stored = new DataView(tail.buffer).getUint32(0, true);
  const tailSum = tail[0] + tail[1] + tail[2] + tail[3];
  return (sum - tailSum + 0x100000000) % 0x100000000 === stored;
};

export interface PickedBytes {
  size: number;
  /** The first GME_HEADER_BYTES bytes (fewer if the file is shorter). */
  header: Uint8Array;
  /** Reads the whole file in pieces for the checksum. */
  chunks: () => Iterable<Uint8Array> | AsyncIterable<Uint8Array>;
}

export type Verdict =
  | { kind: 'ok' }
  | { kind: 'reject'; reason: 'not-gme' | 'damaged' }
  | { kind: 'confirm'; reasons: Array<ConfirmReason> };

export type ConfirmReason = 'size' | 'checksum' | 'other-id';

/**
 * Decides whether a picked file may go onto the pen as the expected catalog file.
 * Not a tiptoi file, or checksum wrong and another size (cut off): reject.
 * Another size or product id than the list says, or a wrong checksum at the
 * size of the list: ask (the file may be newer than the list, and the checksum
 * rule is checked on two real files only).
 */
export const checkPickedFile = async (
  file: PickedBytes,
  expected: { id: string; size: number }
): Promise<Verdict> => {
  const header = readHeader(file.header);
  if (!header) return { kind: 'reject', reason: 'not-gme' };
  const checksumOk = await verifyChecksum(file.chunks());
  const reasons: Array<ConfirmReason> = [];
  if (file.size !== expected.size) {
    if (!checksumOk) return { kind: 'reject', reason: 'damaged' };
    reasons.push('size');
  } else if (!checksumOk) {
    // the checksum rule is confirmed on two real files only: ask, do not refuse
    reasons.push('checksum');
  }
  if (/^\d+$/.test(expected.id) && header.productId !== Number(expected.id)) {
    reasons.push('other-id');
  }
  return reasons.length ? { kind: 'confirm', reasons } : { kind: 'ok' };
};
