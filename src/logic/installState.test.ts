import assert from 'node:assert/strict';
import test from 'node:test';

import { installState } from './installState.ts';
import type { GameFile } from './types.ts';

const file = (fileName: string, size: number, unavailableSince?: string): GameFile => ({
  fileName,
  id: '1',
  url: `https://cdn.ravensburger.de/db/applications/${fileName}`,
  version: '20200101',
  size,
  ...(unavailableSince ? { unavailableSince } : {}),
});
const two = [file('WissenQuizzen3.gme', 24567555), file('WissenManage.gme', 18213)];

// Why: "installed" only when name and size of every file match.
test('all files with the right size: installed', () => {
  const pen = [
    { name: 'WissenQuizzen3.gme', size: 24567555 },
    { name: 'wissenmanage.gme', size: 18213 },
  ];
  assert.equal(installState(two, pen), 'installed');
});

// Why: the old app called a product with two files installed after one.
test('one of two files missing: incomplete', () => {
  assert.equal(installState(two, [{ name: 'WissenManage.gme', size: 18213 }]), 'incomplete');
});

// Why: the old app called an empty or cut-off file on the pen installed.
test('a file of other size: update', () => {
  const pen = [
    { name: 'WissenQuizzen3.gme', size: 0 },
    { name: 'WissenManage.gme', size: 18213 },
  ];
  assert.equal(installState(two, pen), 'update');
});

// Why: nothing on the pen gives the normal download button.
test('nothing on the pen: missing', () => {
  assert.equal(installState(two, []), 'missing');
});

// Why: files with unavailableSince cannot be downloaded any more; they must
// not turn the state into "incomplete".
test('unavailable files are left out, all unavailable: unavailable', () => {
  const mixed = [file('A.gme', 10), file('B.gme', 20, '2026-12-20')];
  assert.equal(installState(mixed, [{ name: 'A.gme', size: 10 }]), 'installed');
  assert.equal(installState([file('B.gme', 20, '2026-12-20')], []), 'unavailable');
});
