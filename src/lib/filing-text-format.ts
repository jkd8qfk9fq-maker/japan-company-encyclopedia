/**
 * The filing-text index (JCE-372): one format, written by build.mjs and read in the reader's browser
 * (src/lib/filing-search.ts). No imports, so plain Node and the bundler both run this file.
 *
 * A paragraph of a filing is one document, numbered in the order of meta.json. Japanese has no spaces, so the index is
 * of character pairs: 「為替変動」 is looked up as 為替・替変・変動, and a paragraph with every pair is a candidate that
 * the text itself then confirms.
 */
export const BUCKETS = 4096;

/** The text as compared: width and case folded, spaces gone. */
export const fold = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

const LETTER = /[\p{L}\p{N}ー々]/u;
const HIRAGANA = /^\p{Script=Hiragana}{2}$/u;

/** The indexed pairs of a folded text. Pairs of two hiragana (「して」「から」) are in nearly every paragraph and left out. */
export function pairs(folded: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + 1 < folded.length; i++) {
    const pair = folded.slice(i, i + 2);
    if (LETTER.test(pair[0]) && LETTER.test(pair[1]) && !HIRAGANA.test(pair)) out.add(pair);
  }
  return out;
}

/** */
export const bucketOf = (pair: string) => (pair.charCodeAt(0) * 31 + pair.charCodeAt(1) * 7) % BUCKETS;

/** Ascending numbers as varint gaps. */
export function encodeList(list: ArrayLike<number>): Uint8Array {
  const out: number[] = [];
  let last = -1;
  for (let i = 0; i < list.length; i++) {
    let gap = list[i] - last;
    last = list[i];
    while (gap > 127) {
      out.push((gap & 127) | 128);
      gap >>>= 7;
    }
    out.push(gap);
  }
  return Uint8Array.from(out);
}

/** */
export function decodeList(bytes: Uint8Array): number[] {
  const out: number[] = [];
  let last = -1;
  let value = 0;
  let shift = 0;
  for (const b of bytes) {
    value |= (b & 127) << shift;
    if (b & 128) shift += 7;
    else {
      last += value;
      out.push(last);
      value = 0;
      shift = 0;
    }
  }
  return out;
}

/** One bucket: a length-prefixed JSON table { pair: [offset, length] }, then the lists. */
export function encodeBucket(entries: [string, Uint8Array][]): Uint8Array {
  const table: Record<string, [number, number]> = {};
  let at = 0;
  for (const [pair, bytes] of entries) {
    table[pair] = [at, bytes.length];
    at += bytes.length;
  }
  const head = new TextEncoder().encode(JSON.stringify(table));
  const out = new Uint8Array(4 + head.length + at);
  new DataView(out.buffer).setUint32(0, head.length);
  out.set(head, 4);
  let to = 4 + head.length;
  for (const [, bytes] of entries) {
    out.set(bytes, to);
    to += bytes.length;
  }
  return out;
}

/** The list of one pair in a bucket; empty when no paragraph has it. */
export function readPair(bucket: Uint8Array, pair: string): number[] {
  const length = new DataView(bucket.buffer, bucket.byteOffset).getUint32(0);
  const table = JSON.parse(new TextDecoder().decode(bucket.subarray(4, 4 + length))) as Record<string, [number, number]>;
  const at = table[pair];
  return at ? decodeList(bucket.subarray(4 + length + at[0], 4 + length + at[0] + at[1])) : [];
}
