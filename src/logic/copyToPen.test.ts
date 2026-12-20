import assert from 'node:assert/strict';
import test from 'node:test';

import { copyToPen } from './copyToPen.ts';

/**
 * A pen folder in memory with the parts of the File System Access API the app
 * uses. Like Chrome, a write goes to a temporary copy and replaces the file
 * only on close(); abort() drops the copy.
 */
const fakePen = (opts: { failOn?: string; error?: string; shrinkOn?: string; failRemove?: boolean } = {}) => {
  const files = new Map<string, number>();
  const pen = {
    files,
    async getFileHandle(name: string, o?: { create?: boolean }) {
      if (!files.has(name) && !o?.create) throw new DOMException('no', 'NotFoundError');
      if (!files.has(name)) files.set(name, 0);
      return {
        async getFile() {
          if (!files.has(name)) throw new DOMException('gone', 'NotFoundError');
          return { size: files.get(name) };
        },
        async createWritable() {
          let pending = 0;
          return {
            async write(blob: Blob) {
              if (opts.failOn === name) throw new DOMException('x', opts.error ?? 'QuotaExceededError');
              pending += blob.size;
            },
            async close() {
              files.set(name, opts.shrinkOn === name ? pending - 1 : pending);
            },
            async abort() {},
          };
        },
      };
    },
    async removeEntry(name: string) {
      if (opts.failRemove) throw new DOMException('gone', 'NotFoundError');
      files.delete(name);
    },
  };
  return pen;
};
const item = (fileName: string, size: number) => ({ fileName, blob: new Blob([new Uint8Array(size)]) });

// Why: normal case with two files; each is read back after writing.
test('copies all files and reports each step', async () => {
  const pen = fakePen();
  const steps: Array<string> = [];
  const result = await copyToPen(pen as any, [item('a.gme', 5), item('b.gme', 7)], (f) => steps.push(f));
  assert.deepEqual(result, { ok: true });
  assert.deepEqual([...pen.files], [['a.gme', 5], ['b.gme', 7]]);
  assert.deepEqual(steps, ['a.gme', 'b.gme']);
});

// Why: pen full while copying: name the reason and remove the started new
// file, so no half book looks installed.
test('pen full: names the reason and removes the new partial file', async () => {
  const pen = fakePen({ failOn: 'b.gme' });
  const result = await copyToPen(pen as any, [item('a.gme', 5), item('b.gme', 7)]);
  assert.deepEqual(result, { ok: false, fileName: 'b.gme', reason: 'full', cleaned: true });
  assert.deepEqual([...pen.files.keys()], ['a.gme']);
});

// Why: when an update fails, the old file stays.
test('a failed update keeps the old file', async () => {
  const pen = fakePen({ failOn: 'a.gme' });
  pen.files.set('a.gme', 3);
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.equal(result.ok, false);
  assert.equal(pen.files.get('a.gme'), 3);
});

// Why: a wrong size read back means a broken file; it is removed and "done"
// must not appear.
test('a wrong size after writing removes the file', async () => {
  const pen = fakePen({ shrinkOn: 'a.gme' });
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'verify', cleaned: true });
  assert.equal(pen.files.has('a.gme'), false);
});

// Why: pen unplugged: reason "gone", and the cleanup cannot work; that is
// reported as such.
test('pen unplugged: reason gone, not cleaned', async () => {
  const pen = fakePen({ failOn: 'a.gme', error: 'NotFoundError', failRemove: true });
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'gone', cleaned: false });
});
