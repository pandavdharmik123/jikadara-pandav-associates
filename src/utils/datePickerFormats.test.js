import test from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';
import {
  DATE_PICKER_FORMATS,
  DASH_DATE_PICKER_FORMATS,
  SHORT_DATE_PICKER_FORMATS,
  LONG_DATE_PICKER_FORMATS,
  DATETIME_PICKER_FORMATS,
  MONTH_PICKER_FORMATS,
} from './datePickerFormats.js';

dayjs.extend(customParseFormat);

function parseAndFormat(input, formats) {
  for (const fmt of formats) {
    const parsed = dayjs(input, fmt, true);
    if (parsed.isValid()) return parsed.format(formats[0]);
  }
  return null;
}

test('DD/MM/YYYY pickers accept 10122026 and format as 10/12/2026', () => {
  assert.equal(parseAndFormat('10122026', DATE_PICKER_FORMATS), '10/12/2026');
  assert.equal(parseAndFormat('10-12-2026', DATE_PICKER_FORMATS), '10/12/2026');
  assert.equal(parseAndFormat('10/12/2026', DATE_PICKER_FORMATS), '10/12/2026');
});

test('DD-MM-YYYY pickers accept 10122026 and format as 10-12-2026', () => {
  assert.equal(parseAndFormat('10122026', DASH_DATE_PICKER_FORMATS), '10-12-2026');
  assert.equal(parseAndFormat('10/12/2026', DASH_DATE_PICKER_FORMATS), '10-12-2026');
});

test('DD/MM/YY pickers accept 10122026 and 101226 and format as 10/12/26', () => {
  assert.equal(parseAndFormat('10122026', SHORT_DATE_PICKER_FORMATS), '10/12/26');
  assert.equal(parseAndFormat('101226', SHORT_DATE_PICKER_FORMATS), '10/12/26');
});

test('DD MMM YYYY pickers accept 10122026 and format as 10 Dec 2026', () => {
  assert.equal(parseAndFormat('10122026', LONG_DATE_PICKER_FORMATS), '10 Dec 2026');
});

test('datetime pickers accept 10122026 and 10122026 1430', () => {
  assert.equal(parseAndFormat('10122026', DATETIME_PICKER_FORMATS), '10/12/2026 12:00 AM');
  assert.equal(parseAndFormat('10122026 1430', DATETIME_PICKER_FORMATS), '10/12/2026 02:30 PM');
});

test('month pickers accept 122026 and format as Dec 2026', () => {
  assert.equal(parseAndFormat('122026', MONTH_PICKER_FORMATS), 'Dec 2026');
});

test('invalid calendar dates are rejected cleanly', () => {
  assert.equal(parseAndFormat('32132026', DATE_PICKER_FORMATS), null);
});
