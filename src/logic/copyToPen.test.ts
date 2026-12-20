import assert from 'node:assert/strict';
import test from 'node:test';

import { copyToPen } from './copyToPen.ts';

interface FakeOptions {
  failOn?: string;
  error?: string;
  /** close() throws this error name for that file. */
  closeFailOn?: string;
  closeError?: string;
  shrinkOn?: string;
  failRemove?: boolean;
  /** write() never settles for that file. */
  hangOn?: string;
  /** getFile() never settles for that file (read-back after close hangs). */
  hangGetFile?: string;
  /** keys() fails: the folder cannot be read. */
  failList?: boolean;
}

/**
 * A pen folder in memory with the parts of the File System Access API the app
 * uses. Like Chrome, a write goes to a temporary copy and replaces the file
 * only on close(); abort() drops the copy. Names are case-sensitive here, so a
 * test can see a second file appear where FAT would have one.
 */
const fakePen = (opts: FakeOptions = {}) => {
  const files = new Map<string, number>();
  const aborted: Array<string> = [];
  const pen = {
    files,
    aborted,
    async *keys() {
      if (opts.failList) throw new DOMException('gone', 'NotFoundError');
      yield* [...files.keys()];
    },
    async getFileHandle(name: string, o?: { create?: boolean }) {
      if (!files.has(name) && !o?.create) throw new DOMException('no', 'NotFoundError');
      if (!files.has(name)) files.set(name, 0);
      return {
        async getFile() {
          if (opts.hangGetFile === name) return new Promise<never>(() => {});
          if (!files.has(name)) throw new DOMException('gone', 'NotFoundError');
          return { size: files.get(name) };
        },
        async createWritable() {
          let pending = 0;
          return {
            async write(data: Uint8Array) {
              if (opts.hangOn === name) return new Promise<void>(() => {});
              if (opts.failOn === name) throw new DOMException('x', opts.error ?? 'QuotaExceededError');
              pending += data.byteLength;
            },
            async close() {
              if (opts.closeFailOn === name) throw new DOMException('x', opts.closeError ?? 'QuotaExceededError');
              files.set(name, opts.shrinkOn === name ? pending - 1 : pending);
            },
            async abort() {
              aborted.push(name);
            },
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

// Why: normal case with two files; each is read back after writing. Writing
// goes in pieces so a 70 MB book shows progress.
test('copies all files in pieces and reports progress', async () => {
  const pen = fakePen();
  const steps: Array<string> = [];
  const result = await copyToPen(pen as any, [item('a.gme', 5), item('b.gme', 7)], {
    chunkSize: 4,
    onStep: (f, done, total) => steps.push(`${f} ${done}/${total}`),
  });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual([...pen.files], [['a.gme', 5], ['b.gme', 7]]);
  assert.deepEqual(steps, ['a.gme 0/5', 'a.gme 4/5', 'a.gme 5/5', 'b.gme 0/7', 'b.gme 4/7', 'b.gme 7/7']);
});

// Why: pen full while copying: name the reason and remove the started new
// file, so no half book looks installed.
test('pen full: names the reason and removes the new partial file', async () => {
  const pen = fakePen({ failOn: 'b.gme' });
  const result = await copyToPen(pen as any, [item('a.gme', 5), item('b.gme', 7)]);
  assert.deepEqual(result, { ok: false, fileName: 'b.gme', reason: 'full', cleanup: 'removed' });
  assert.deepEqual([...pen.files.keys()], ['a.gme']);
});

// Why: when an update fails, the old file stays, and the app must not claim
// it removed anything; it says the file on the pen may be incomplete.
test('a failed update keeps the old file and says so', async () => {
  const pen = fakePen({ failOn: 'a.gme' });
  pen.files.set('a.gme', 3);
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'full', cleanup: 'existing-kept' });
  assert.equal(pen.files.get('a.gme'), 3);
});

// Why: a wrong size read back means a broken file; it is removed and "done"
// must not appear.
test('a wrong size after writing removes the file', async () => {
  const pen = fakePen({ shrinkOn: 'a.gme' });
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'verify', cleanup: 'removed' });
  assert.equal(pen.files.has('a.gme'), false);
});

// Why: pen unplugged: reason "gone", and the cleanup cannot work; that is
// reported as such.
test('pen unplugged: reason gone, removal failed', async () => {
  const pen = fakePen({ failOn: 'a.gme', error: 'NotFoundError', failRemove: true });
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'gone', cleanup: 'remove-failed' });
});

// Why: Chrome moves the temporary copy into place on close(); a full pen can
// fail there. A new file is removed, an existing one is reported honestly
// (review 2026-12-20).
test('a failing close() is reported and cleaned up like a failing write', async () => {
  const fresh = fakePen({ closeFailOn: 'a.gme' });
  assert.deepEqual(await copyToPen(fresh as any, [item('a.gme', 5)]), {
    ok: false,
    fileName: 'a.gme',
    reason: 'full',
    cleanup: 'removed',
  });
  assert.equal(fresh.files.has('a.gme'), false);
  assert.deepEqual(fresh.aborted, ['a.gme']);

  const update = fakePen({ closeFailOn: 'a.gme', closeError: 'InvalidStateError' });
  update.files.set('a.gme', 3);
  assert.deepEqual(await copyToPen(update as any, [item('a.gme', 5)]), {
    ok: false,
    fileName: 'a.gme',
    reason: 'gone',
    cleanup: 'existing-kept',
  });
  assert.equal(update.files.get('a.gme'), 3);
});

// Why: a picked file that cannot be read any more (deleted from Downloads,
// permission gone) is not a pen problem; "pen not reachable" would send the
// user looking at the cable (review 2026-12-20).
test('a source file that cannot be read is reported as such', async () => {
  const pen = fakePen();
  const unreadable = {
    size: 5,
    slice: () => ({ arrayBuffer: () => Promise.reject(new DOMException('x', 'NotReadableError')) }),
  };
  const result = await copyToPen(pen as any, [{ fileName: 'a.gme', blob: unreadable as any }]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'source', cleanup: 'removed' });
  assert.equal(pen.files.has('a.gme'), false);
});

// Why: FAT ignores case; if the pen shows "WISSENMANAGE.GME", writing
// "WissenManage.gme" must replace that file and never add a second entry
// (review 2026-12-20).
test('an existing file in other case is overwritten under its own name', async () => {
  const pen = fakePen();
  pen.files.set('WISSENMANAGE.GME', 3);
  const result = await copyToPen(pen as any, [item('WissenManage.gme', 5)]);
  assert.deepEqual(result, { ok: true });
  assert.deepEqual([...pen.files], [['WISSENMANAGE.GME', 5]]);
});

// Why: a write that hangs (pen half unplugged) would lock the dialog; the
// cancel button aborts it, removes the new file and frees the dialog.
test('cancelling a hanging write ends the copy and cleans up', async () => {
  const pen = fakePen({ hangOn: 'a.gme' });
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 20);
  const result = await copyToPen(pen as any, [item('a.gme', 5)], { signal: controller.signal });
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'cancelled', cleanup: 'removed' });
  assert.deepEqual(pen.aborted, ['a.gme']);
  assert.equal(pen.files.has('a.gme'), false);
});

// Why: if even the removal hangs, the dialog must still come back.
test('a hanging removal ends as remove-failed after the time limit', async () => {
  const pen = fakePen({ hangOn: 'a.gme' });
  pen.removeEntry = () => new Promise<void>(() => {});
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 10);
  const result = await copyToPen(pen as any, [item('a.gme', 5)], { signal: controller.signal, cleanupMs: 30 });
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'cancelled', cleanup: 'remove-failed' });
});

// Why: once close() went through, the new file is in place; a cancel during
// the read-back must not delete it, least of all an older file it replaced
// (review round 2, 2026-12-20).
test('a cancel after close() keeps the written file and says it is unchecked', async () => {
  const pen = fakePen({ hangGetFile: 'a.gme' });
  pen.files.set('a.gme', 3);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 20);
  const result = await copyToPen(pen as any, [item('a.gme', 5)], { signal: controller.signal });
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'cancelled', cleanup: 'unverified' });
  assert.equal(pen.files.get('a.gme'), 5);
});

// Why: if the folder cannot even be listed, nothing was written; the app
// must not claim it removed a partial file (review round 2, 2026-12-20).
test('a folder that cannot be read reports that nothing was written', async () => {
  const pen = fakePen({ failList: true });
  const result = await copyToPen(pen as any, [item('a.gme', 5)]);
  assert.deepEqual(result, { ok: false, fileName: 'a.gme', reason: 'gone', cleanup: 'nothing-written' });
});
