import test from 'node:test';
import assert from 'node:assert/strict';
import { createPropertyTaxData } from '../constants/propertyTaxData.js';
import { PROPERTY_TAX_LAYOUT } from '../constants/propertyTaxLayout.js';
import { buildPropertyTaxOverlays } from './propertyTaxOverlay.js';
import { convertUnicodeToGhanshyamLegacy } from '../../../utils/ghanshyamLegacy.js';

const HAS_GUJARATI_UNICODE = /[\u0A80-\u0AFF]/;

function getApplicantOps(name) {
  const data = createPropertyTaxData();
  data.transferee.name = name;
  return buildPropertyTaxOverlays(data).filter(
    (op) =>
      op.page === 1 &&
      op.type === 'text' &&
      (op.y === PROPERTY_TAX_LAYOUT.page1.applicantName.top ||
        op.y === PROPERTY_TAX_LAYOUT.page1.applicantNameLine2.top)
  );
}

test('short Unicode applicant name converts to Ghanshyam and renders centered on line 1 only', () => {
  const ops = getApplicantOps('રમેશભાઈ પટેલ');
  assert.equal(ops.length, 1);
  assert.equal(ops[0].x, PROPERTY_TAX_LAYOUT.page1.applicantName.x);
  assert.equal(ops[0].y, PROPERTY_TAX_LAYOUT.page1.applicantName.top);
  assert.equal(ops[0].align, 'center');
  assert.equal(ops[0].text, convertUnicodeToGhanshyamLegacy('રમેશભાઈ પટેલ'));
  assert.equal(HAS_GUJARATI_UNICODE.test(ops[0].text), false);
});

test('long Unicode applicant name converts to Ghanshyam and wraps onto continuation line 2', () => {
  const fullName = 'ધાર્મિક ભરતભાઈ અનાદભાઈ પાંડવ તે કલ્યાણભાઈ ના પુત્ર';
  const ops = getApplicantOps(fullName);
  assert.equal(ops.length, 2);
  assert.equal(ops[0].x, PROPERTY_TAX_LAYOUT.page1.applicantName.x);
  assert.equal(ops[0].y, PROPERTY_TAX_LAYOUT.page1.applicantName.top);
  assert.equal(ops[0].align, 'left');
  assert.equal(ops[1].x, PROPERTY_TAX_LAYOUT.page1.applicantNameLine2.x);
  assert.equal(ops[1].y, PROPERTY_TAX_LAYOUT.page1.applicantNameLine2.top);
  assert.equal(ops[1].align, 'left');
  assert.equal(`${ops[0].text} ${ops[1].text}`, convertUnicodeToGhanshyamLegacy(fullName));
  assert.equal(HAS_GUJARATI_UNICODE.test(ops[0].text), false);
  assert.equal(HAS_GUJARATI_UNICODE.test(ops[1].text), false);
  assert.ok(ops[0].size >= 11.5, `Expected readable size >= 11.5, got ${ops[0].size}`);
});

test('legacy Ghanshyam text stays untouched and wraps cleanly across both lines', () => {
  const legacyFullName = convertUnicodeToGhanshyamLegacy(
    'ધાર્મિક ભરતભાઈ અનાદભાઈ પાંડવ તે કલ્યાણભાઈ ના પુત્ર'
  );
  const ops = getApplicantOps(legacyFullName);
  assert.equal(ops.length, 2);
  assert.equal(`${ops[0].text} ${ops[1].text}`, legacyFullName);
});

test('all Unicode table fields convert to Ghanshyam legacy for preview and PDF consistency', () => {
  const data = createPropertyTaxData();
  data.owner.name = 'મહેશભાઈ પટેલ';
  data.owner.address = 'સુરત';
  data.division = 'અડાજણ';
  data.boundaries.east = 'રોડ';
  data.documents = 'દસ્તાવેજ નં. ૧૨૩';

  const ops = buildPropertyTaxOverlays(data);
  for (const op of ops) {
    if (op.type === 'text') {
      assert.equal(HAS_GUJARATI_UNICODE.test(op.text), false, `Unexpected Unicode in text op: ${op.text}`);
    }
    if (op.type === 'block') {
      for (const line of op.lines) {
        assert.equal(HAS_GUJARATI_UNICODE.test(line), false, `Unexpected Unicode in block line: ${line}`);
      }
    }
  }
});

test('explicit applicantName override takes precedence and converts + wraps across both lines', () => {
  const data = createPropertyTaxData();
  data.transferee.name = 'રમેશભાઈ પટેલ';
  data.applicantName = 'ધાર્મિક ભરતભાઈ અનાદભાઈ પાંડવ તે કલ્યાણભાઈ ના પુત્ર';

  const ops = buildPropertyTaxOverlays(data).filter(
    (op) =>
      op.page === 1 &&
      op.type === 'text' &&
      (op.y === PROPERTY_TAX_LAYOUT.page1.applicantName.top ||
        op.y === PROPERTY_TAX_LAYOUT.page1.applicantNameLine2.top)
  );

  assert.equal(ops.length, 2);
  assert.equal(`${ops[0].text} ${ops[1].text}`, convertUnicodeToGhanshyamLegacy(data.applicantName));
});
