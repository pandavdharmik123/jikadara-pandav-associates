import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pruneStalePunctuationTransliterationCache,
  transliterateWordPreservingPunctuation,
} from './transliterateBridge.js';

const mockGoogle = async (segment) => {
  const dict = {
    dharmik: ['ધાર્મિક', 'ધર્મીક'],
    patel: ['પટેલ'],
  };
  return dict[segment.toLowerCase()] || [];
};

test('preserves trailing comma when transliterating Latin word', async () => {
  const res = await transliterateWordPreservingPunctuation('dharmik,', mockGoogle);
  assert.deepEqual(res, ['ધાર્મિક,', 'ધર્મીક,']);
});

test('preserves surrounding parentheses and punctuation', async () => {
  const res = await transliterateWordPreservingPunctuation('(dharmik).', mockGoogle);
  assert.deepEqual(res, ['(ધાર્મિક).', '(ધર્મીક).']);
});

test('preserves comma between adjacent Latin tokens without spaces', async () => {
  const res = await transliterateWordPreservingPunctuation('dharmik,patel', mockGoogle);
  assert.deepEqual(res, ['ધાર્મિક,પટેલ']);
});

test('returns empty list for already-transliterated Gujarati word with comma so fallback keeps exact token', async () => {
  let called = false;
  const res = await transliterateWordPreservingPunctuation('ધાર્મિક,', async () => {
    called = true;
    return ['ધાર્મિક'];
  });
  assert.equal(called, false);
  assert.deepEqual(res, []);
});

test('returns empty list for standalone punctuation or digits', async () => {
  assert.deepEqual(await transliterateWordPreservingPunctuation(',', mockGoogle), []);
  assert.deepEqual(await transliterateWordPreservingPunctuation('123,', mockGoogle), []);
});

test('plain Latin word behaves identically to direct lookup', async () => {
  const res = await transliterateWordPreservingPunctuation('dharmik', mockGoogle);
  assert.deepEqual(res, ['ધાર્મિક', 'ધર્મીક']);
});

test('pruneStalePunctuationTransliterationCache removes broken punctuation entries and keeps valid ones', () => {
  let store = JSON.stringify({
    gu: {
      'ધાર્મિક,': { suggestions: ['ધાર્મિક', 'ધાર્મિક,'], frequency: 3 },
      'dharmik,': { suggestions: ['ધાર્મિક', 'dharmik,'], frequency: 2 },
      'patel.': { suggestions: ['પટેલ.', 'patel.'], frequency: 1 },
      dharmik: { suggestions: ['ધાર્મિક', 'dharmik'], frequency: 5 },
    },
  });

  const mockStorage = {
    getItem: () => store,
    setItem: (_k, val) => {
      store = val;
    },
  };

  const changed = pruneStalePunctuationTransliterationCache(mockStorage);
  assert.equal(changed, true);

  const parsed = JSON.parse(store);
  assert.equal(parsed.gu['ધાર્મિક,'], undefined);
  assert.equal(parsed.gu['dharmik,'], undefined);
  assert.deepEqual(parsed.gu['patel.'], { suggestions: ['પટેલ.', 'patel.'], frequency: 1 });
  assert.deepEqual(parsed.gu.dharmik, { suggestions: ['ધાર્મિક', 'dharmik'], frequency: 5 });
});
