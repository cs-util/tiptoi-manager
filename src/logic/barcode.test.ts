import assert from 'node:assert/strict';
import test from 'node:test';

import { articleFromBarcode } from './barcode.ts';

// Why: real codes printed on tiptoi books (ISBN) and boxes (EAN), as listed by a shop.
test('books and boxes carry the article number', () => {
  const codes: Record<string, string> = {
    '9783473492282': '49228',
    '9783473493067': '49306',
    '9783473492589': '49258',
    '4005556001248': '00124',
    '4005556001309': '00130',
    '4005556001989': '00198',
  };
  for (const [code, article] of Object.entries(codes)) assert.equal(articleFromBarcode(code), article, code);
});

// Why: a misread digit must not open another book; every single wrong digit breaks the check digit.
test('one wrong digit is never accepted', () => {
  const code = '9783473492282';
  for (let i = 0; i < code.length; i++) {
    for (let d = 1; d < 10; d++) {
      const wrong = code.slice(0, i) + ((Number(code[i]) + d) % 10) + code.slice(i + 1);
      assert.equal(articleFromBarcode(wrong), null, wrong);
    }
  }
});

// Why: the camera also sees codes of other goods and other kinds of codes.
test('other codes give nothing', () => {
  for (const code of ['', '4006381333931', '978347349228', 'https://example.org', '9783161484100']) {
    assert.equal(articleFromBarcode(code), null, code);
  }
});

// Why: hyphens and spaces appear when the number is typed from the back cover.
test('typed codes may contain hyphens and spaces', () => {
  assert.equal(articleFromBarcode('978-3-473-49228-2'), '49228');
  assert.equal(articleFromBarcode('4 005556 001248'), '00124');
});
