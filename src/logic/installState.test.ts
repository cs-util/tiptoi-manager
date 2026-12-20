import assert from 'node:assert/strict';
import test from 'node:test';

import { createLatest, installState, planInstall, recordConfirmed } from './installState.ts';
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

const v = (f: GameFile, version: string) => ({ ...f, version });
const savedOf = (f: GameFile, over: Partial<{ size: number; version: string }> = {}) => ({
  fileName: f.fileName,
  size: f.size,
  version: f.version,
  ...over,
});

// Why: a book Ravensburger no longer offers can still be installed from a
// copy kept in the browser; the dialog showed "all files are already on the
// pen" instead (review 2026-12-20).
test('an unavailable file with a kept copy is needed, without one it is not', () => {
  const gone = file('B.gme', 20, '2026-12-20');
  const withCopy = planInstall([gone], [], [savedOf(gone)]);
  assert.equal(withCopy.state, 'missing');
  assert.deepEqual(withCopy.needed.map((f) => f.file.fileName), ['B.gme']);
  assert.equal(withCopy.needed[0].downloadable, false);
  assert.equal(withCopy.needed[0].saved, 'current');

  const without = planInstall([gone], []);
  assert.equal(without.state, 'unavailable');
  assert.deepEqual(without.needed, []);
  assert.deepEqual(without.relevant, []);
});

// Why: an old copy in the browser must not hide the download link of a newer
// file; it is only "older" (review 2026-12-20).
test('a kept copy counts as current only with the version and size of the list', () => {
  const a = file('A.gme', 10);
  const plan = (saved: ReturnType<typeof savedOf>) => planInstall([a], [], [saved]).files[0];
  assert.equal(plan(savedOf(a)).saved, 'current');
  assert.equal(plan(savedOf(a, { version: '20190101' })).saved, 'older');
  assert.equal(plan(savedOf(a, { size: 9 })).saved, 'older');
  assert.equal(plan(savedOf(a)).downloadable, true);
  assert.equal(planInstall([{ ...a, url: '' }], []).files[0].downloadable, false);
});

// Why: after "use it anyway" with another size the book stayed "update"
// forever; the confirmed size counts until the list names a new size or
// version (review 2026-12-20).
test('a confirmed size counts as installed until the list changes', () => {
  const a = file('A.gme', 90);
  const pen = [{ name: 'a.gme', size: 100 }];
  assert.equal(installState([a], pen), 'update');
  const confirmed = recordConfirmed({}, a, 100);
  assert.equal(installState([a], pen, [], confirmed), 'installed');
  assert.equal(installState([{ ...a, size: 95 }], pen, [], confirmed), 'update');
  assert.equal(installState([v(a, '20210101')], pen, [], confirmed), 'update');
  // a kept copy of the confirmed size is current, too
  assert.equal(planInstall([a], [], [savedOf(a, { size: 100 })], confirmed).files[0].saved, 'current');
});

// Why: FAT ignores case; the plan names the file as it is on the pen so that
// nothing is written twice.
test('the plan finds a file on the pen in other case', () => {
  const a = file('WissenManage.gme', 18213);
  const plan = planInstall([a], [{ name: 'WISSENMANAGE.GME', size: 18213 }]);
  assert.equal(plan.files[0].penName, 'WISSENMANAGE.GME');
  assert.equal(plan.files[0].onPen, true);
  assert.equal(plan.state, 'installed');
});

// Why: picking again while the first check still runs must not let the late
// result of the first file overwrite the second (review 2026-12-20).
test('only the latest start per key is current', () => {
  const latest = createLatest();
  const first = latest.start('A.gme');
  const other = latest.start('B.gme');
  const second = latest.start('A.gme');
  assert.equal(first(), false);
  assert.equal(second(), true);
  assert.equal(other(), true);
});

// Why: an older kept copy chosen on purpose and confirmed with another size
// must not make the book look installed; the list has a newer file
// (review round 2, 2026-12-20).
test('a size confirmed for an older copy does not count as installed', () => {
  const a = file('A.gme', 90);
  const pen = [{ name: 'A.gme', size: 100 }];
  const older = recordConfirmed({}, a, 100, '20190101');
  assert.equal(installState([a], pen, [], older), 'update');
  const same = recordConfirmed({}, a, 100, a.version);
  assert.equal(installState([a], pen, [], same), 'installed');
});
