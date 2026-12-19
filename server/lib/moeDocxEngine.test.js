import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import {
  MOE_FACILITY_OPTIONS,
  buildSanctionRefNo,
  getFacilityByName,
  getSanctionRefByFacilityName,
} from '../config/moeFacilities.js';
import { generateMoeDocx } from '../services/moeDocxEngine.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function getVMergeMode(tcNode) {
  const tcPr = Array.from(tcNode.childNodes).find(
    (n) => n.nodeType === 1 && n.localName === 'tcPr'
  );
  if (!tcPr) return 'none';
  const vMerge = Array.from(tcPr.childNodes).find(
    (n) => n.nodeType === 1 && n.localName === 'vMerge'
  );
  if (!vMerge) return 'none';
  return vMerge.getAttribute('w:val') || vMerge.getAttribute('val') || 'continue';
}

function getCellText(tcNode) {
  return Array.from(tcNode.getElementsByTagNameNS(W_NS, 't'))
    .map((n) => n.textContent || '')
    .join('');
}

function hasCantSplit(trNode) {
  const trPr = Array.from(trNode.childNodes).find(
    (n) => n.nodeType === 1 && n.localName === 'trPr'
  );
  if (!trPr) return false;
  return Array.from(trPr.childNodes).some(
    (n) => n.nodeType === 1 && n.localName === 'cantSplit'
  );
}

test('MOE_FACILITY_OPTIONS maps all 6 predefined facilities to exact sanction ref numbers', () => {
  assert.equal(MOE_FACILITY_OPTIONS.length, 6);
  assert.equal(
    getSanctionRefByFacilityName('POWER HOME BRE'),
    'PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27'
  );
  assert.equal(
    getSanctionRefByFacilityName('INSURANCE LOAN'),
    'IN_LNPINS_FLOATING_BRE/FINNONE_31957425/ADAJAN ASC-/26-27'
  );
  assert.equal(
    getSanctionRefByFacilityName('POWER HOME VANILLA BRE'),
    'PH_LNPHG_FLOATING_BRE/16999900/RAC-SURAT RAC/ 26-27'
  );
  assert.equal(
    getSanctionRefByFacilityName('ASSET POWER ASHA BRE'),
    'PC_LNPCP_ASHA_BRE/31892988/RAC-ADAJAN ASC/ 26-27'
  );
  assert.equal(
    getSanctionRefByFacilityName('ASSET POWER BRE'),
    'LP_LNLAP_BRE/32083889/RAC-ADAJAN ASC/ 26-27'
  );
  assert.equal(
    getSanctionRefByFacilityName('POWER HOME STAF BRE'),
    'PH_FIXED_STAF_BRE/31484577/ADAJAN ASC-/26-27'
  );
});

test('generateMoeDocx merges Schedule III Facility Agreements (3+2+4) and Sanction Letters (3+2) independently', async () => {
  const formData = {
    schedule1: {
      depositPlace: 'SURAT',
      depositDate: '2026-12-19',
      bankName: 'Axis Bank Limited',
      bankBranchAddress: 'Adajan, Surat',
      authorizedOfficerName: 'Mr. Test Officer',
      authorizedOfficerDesignation: 'Manager',
    },
    schedule2: {
      securityProviders: [{ id: 'sp-1', fullName: 'Test Owner', age: 'Adult', residentialAddress: 'Surat' }],
    },
    schedule3: {
      borrowers: [{ id: 'br-1', fullName: 'Test Borrower', age: 'Adult', residentialAddress: 'Surat' }],
      facilityAgreements: [
        {
          id: 'fa-1',
          facilityId: 'fac-1',
          facilityName: 'POWER HOME BRE',
          groupDescription: 'Facility Agreement #1',
          details: [
            { id: 'fad-1', agreementDescription: 'FA1 Detail 1' },
            { id: 'fad-2', agreementDescription: 'FA1 Detail 2' },
            { id: 'fad-3', agreementDescription: 'FA1 Detail 3' },
          ],
        },
        {
          id: 'fa-2',
          facilityId: 'fac-2',
          facilityName: 'INSURANCE LOAN',
          groupDescription: 'Facility Agreement #2',
          details: [
            { id: 'fad-4', agreementDescription: 'FA2 Detail 1' },
            { id: 'fad-5', agreementDescription: 'FA2 Detail 2' },
          ],
        },
        {
          id: 'fa-3',
          facilityId: 'fac-3',
          facilityName: 'ASSET POWER BRE',
          groupDescription: 'Facility Agreement #3',
          details: [
            { id: 'fad-6', agreementDescription: 'FA3 Detail 1' },
            { id: 'fad-7', agreementDescription: 'FA3 Detail 2' },
            { id: 'fad-8', agreementDescription: 'FA3 Detail 3' },
            { id: 'fad-9', agreementDescription: 'FA3 Detail 4' },
          ],
        },
      ],
      sanctionLetters: [
        {
          id: 'sl-1',
          facilityId: 'fac-1',
          associatedFacility: 'POWER HOME BRE',
          groupDescription: 'Sanction Letter #1',
          details: [
            { id: 'sld-1', sanctionDate: '2026-12-01', additionalDetails: 'SL1-D1' },
            { id: 'sld-2', sanctionDate: '2026-12-02', additionalDetails: 'SL1-D2' },
            { id: 'sld-3', sanctionDate: '2026-12-03', additionalDetails: 'SL1-D3' },
          ],
        },
        {
          id: 'sl-2',
          facilityId: 'fac-2',
          associatedFacility: 'INSURANCE LOAN',
          groupDescription: 'Sanction Letter #2',
          details: [
            { id: 'sld-4', sanctionDate: '2026-12-04', additionalDetails: 'SL2-D1' },
            { id: 'sld-5', sanctionDate: '2026-12-05', additionalDetails: 'SL2-D2' },
          ],
        },
      ],
      facilities: [
        { id: 'fac-1', facilityName: 'POWER HOME BRE', facilityAmount: '1000000' },
        { id: 'fac-2', facilityName: 'INSURANCE LOAN', facilityAmount: '250000' },
        { id: 'fac-3', facilityName: 'ASSET POWER BRE', facilityAmount: '50000' },
      ],
    },
    schedule4: { titleDocuments: [] },
    schedule5: { properties: [{ boundaries: { east: 'A', west: 'B', north: 'C', south: 'D' } }] },
    schedule6: { hasExistingCharges: 'NIL', existingCharges: [] },
  };

  const docxBuffer = await generateMoeDocx(formData);
  const zip = await JSZip.loadAsync(docxBuffer);
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');

  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  const sch3Table = tables.find((t) => {
    const firstRow = Array.from(t.childNodes).find((n) => n.nodeType === 1 && n.localName === 'tr');
    const txt = firstRow ? getCellText(firstRow) : '';
    return txt.includes('S.No.') && txt.includes('Terms');
  });
  assert.ok(sch3Table, 'Schedule III table must exist');

  const rows = Array.from(sch3Table.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tr');

  // Header (1) + Borrower rows (2) + (3+2+4=9 FA rows) + (3+2=5 SL rows) + 1 Fac header + 3 Fac rows + 1 Total + 2 bottom rows = 24
  assert.equal(rows.length, 24);

  // Facility Agreements: rows 3..11 (9 rows) -> single vertically merged Col 1 cell with "Description of the Facility Agreement(s)"
  const faRows = rows.slice(3, 12);
  const faCol1Merges = faRows.map((tr) => {
    const cells = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
    return getVMergeMode(cells[1]);
  });
  assert.deepEqual(faCol1Merges, [
    'restart', 'continue', 'continue',
    'continue', 'continue',
    'continue', 'continue', 'continue', 'continue',
  ]);

  const faCol1Texts = faRows.map((tr) => {
    const cells = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
    return getCellText(cells[1]);
  });
  assert.deepEqual(faCol1Texts, [
    'Description of the Facility Agreement(s)', '', '', '', '', '', '', '', '',
  ]);

  const faCol2Texts = faRows.map((tr) => {
    const cells = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
    return getCellText(cells[2]);
  });
  assert.deepEqual(faCol2Texts, [
    'FA1 Detail 1', 'FA1 Detail 2', 'FA1 Detail 3',
    'FA2 Detail 1', 'FA2 Detail 2',
    'FA3 Detail 1', 'FA3 Detail 2', 'FA3 Detail 3', 'FA3 Detail 4',
  ]);

  faRows.forEach((tr) => assert.equal(hasCantSplit(tr), true));

  // Sanction Letters: rows 12..16 (5 rows) -> single vertically merged Col 1 cell with "Sanction Letter details"
  const slRows = rows.slice(12, 17);
  const slCol1Merges = slRows.map((tr) => {
    const cells = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
    return getVMergeMode(cells[1]);
  });
  assert.deepEqual(slCol1Merges, [
    'restart', 'continue', 'continue',
    'continue', 'continue',
  ]);

  const slCol1Texts = slRows.map((tr) => {
    const cells = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
    return getCellText(cells[1]);
  });
  assert.deepEqual(slCol1Texts, [
    'Sanction Letter details', '', '', '', '',
  ]);

  // Verify mapped sanction ref numbers appear in Col 2
  const slCol2Texts = slRows.map((tr) => {
    const cells = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
    return getCellText(cells[2]);
  });
  assert.ok(slCol2Texts[0].includes('PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27'));
  assert.ok(slCol2Texts[3].includes('IN_LNPINS_FLOATING_BRE/FINNONE_31957425/ADAJAN ASC-/26-27'));

  // Verify Financial Facilities Total row (row index 21)
  const totalRowCells = Array.from(rows[21].childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
  assert.ok(getCellText(totalRowCells[2]).includes('13,00,000/-'));
  assert.ok(getCellText(totalRowCells[2]).includes('Thirteen Lakh Rupees Only'));
});

test('generateMoeDocx preserves backward compatibility with legacy flat schedule3 records', async () => {
  const legacyFormData = {
    schedule1: {
      depositPlace: 'SURAT',
      depositDate: '2026-12-19',
      bankName: 'Axis Bank Limited',
      bankBranchAddress: 'Adajan, Surat',
      authorizedOfficerName: 'Mr. Legacy Officer',
      authorizedOfficerDesignation: 'Manager',
    },
    schedule2: {
      securityProviders: [{ fullName: 'Legacy Owner', residentialAddress: 'Surat' }],
    },
    schedule3: {
      borrowers: [{ fullName: 'Legacy Borrower', residentialAddress: 'Surat' }],
      facilityAgreements: [
        { facilityName: 'POWER HOME BRE', executionPlace: 'SURAT' },
        { facilityName: 'INSURANCE LOAN', executionPlace: 'SURAT' },
      ],
      sanctionLetters: [
        { associatedFacility: 'POWER HOME BRE', sanctionDate: '2026-12-01' },
        { associatedFacility: 'INSURANCE LOAN', sanctionDate: '2026-12-02' },
      ],
      facilities: [
        { facilityName: 'POWER HOME BRE', facilityAmount: '500000' },
        { facilityName: 'INSURANCE LOAN', facilityAmount: '25000' },
      ],
    },
    schedule4: { titleDocuments: [] },
    schedule5: { properties: [{ boundaries: { east: 'A', west: 'B', north: 'C', south: 'D' } }] },
    schedule6: { hasExistingCharges: 'NIL', existingCharges: [] },
  };

  const docxBuffer = await generateMoeDocx(legacyFormData);
  const zip = await JSZip.loadAsync(docxBuffer);
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');

  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  const sch3Table = tables.find((t) => {
    const firstRow = Array.from(t.childNodes).find((n) => n.nodeType === 1 && n.localName === 'tr');
    const txt = firstRow ? getCellText(firstRow) : '';
    return txt.includes('S.No.') && txt.includes('Terms');
  });
  const rows = Array.from(sch3Table.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tr');

  // 1 + 2 + 2 FA + 2 SL + 1 Fac header + 2 Fac + 1 Total + 2 bottom = 13
  assert.equal(rows.length, 13);

  const sl1Text = getCellText(Array.from(rows[5].childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc')[2]);
  const sl2Text = getCellText(Array.from(rows[6].childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc')[2]);
  assert.ok(sl1Text.includes('PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27'));
  assert.ok(sl2Text.includes('IN_LNPINS_FLOATING_BRE/FINNONE_31957425/ADAJAN ASC-/26-27'));
});

test('buildSanctionRefNo handles segmented edits and propagates custom sanctionRefNo into Schedule III DOCX', async () => {
  const ph = getFacilityByName('POWER HOME BRE');
  assert.ok(ph);
  assert.equal(
    buildSanctionRefNo({
      sanctionCode: ph.sanctionCode,
      sanctionNumberPrefix: ph.sanctionNumberPrefix,
      sanctionNumber: '99887766',
      sanctionBranch: ph.sanctionBranch,
      yearSeparator: ph.yearSeparator,
      sanctionYear: '27-28',
    }),
    'PH_PSL_FLOATING_BRE/99887766/RAC-ADAJAN ASC/ 27-28'
  );

  const ins = getFacilityByName('INSURANCE LOAN');
  assert.ok(ins);
  const editedInsRef = buildSanctionRefNo({
    sanctionCode: ins.sanctionCode,
    sanctionNumberPrefix: ins.sanctionNumberPrefix,
    sanctionNumber: '55443322',
    sanctionBranch: ins.sanctionBranch,
    yearSeparator: ins.yearSeparator,
    sanctionYear: '27-28',
  });
  assert.equal(
    editedInsRef,
    'IN_LNPINS_FLOATING_BRE/FINNONE_55443322/ADAJAN ASC-/27-28'
  );

  const customFormData = {
    schedule1: {
      depositPlace: 'SURAT',
      depositDate: '2026-12-19',
      bankName: 'Axis Bank Limited',
      bankBranchAddress: 'Adajan, Surat',
      authorizedOfficerName: 'Mr. Test Officer',
      authorizedOfficerDesignation: 'Manager',
    },
    schedule2: {
      securityProviders: [{ id: 'sp-1', fullName: 'Test Owner', age: 'Adult', residentialAddress: 'Surat' }],
    },
    schedule3: {
      borrowers: [{ id: 'br-1', fullName: 'Test Borrower', age: 'Adult', residentialAddress: 'Surat' }],
      facilityAgreements: [
        {
          id: 'fa-1',
          facilityId: 'fac-1',
          facilityName: 'INSURANCE LOAN',
          executionPlace: 'VESU',
          executionDate: '2026-12-10',
          sanctionRefNo: editedInsRef,
        },
      ],
      sanctionLetters: [
        {
          id: 'sl-1',
          facilityId: 'fac-1',
          associatedFacility: 'INSURANCE LOAN',
          sanctionDate: '2026-12-09',
          sanctionRefNo: editedInsRef,
        },
      ],
      facilities: [
        {
          id: 'fac-1',
          facilityName: 'INSURANCE LOAN',
          sanctionRefNo: editedInsRef,
          facilityAmount: '75000',
        },
      ],
    },
    schedule4: { titleDocuments: [] },
    schedule5: { properties: [{ boundaries: { east: 'A', west: 'B', north: 'C', south: 'D' } }] },
    schedule6: { hasExistingCharges: 'NIL', existingCharges: [] },
  };

  const docxBuffer = await generateMoeDocx(customFormData);
  const zip = await JSZip.loadAsync(docxBuffer);
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  const sch3Table = tables.find((t) => {
    const firstRow = Array.from(t.childNodes).find((n) => n.nodeType === 1 && n.localName === 'tr');
    const txt = firstRow ? getCellText(firstRow) : '';
    return txt.includes('S.No.') && txt.includes('Terms');
  });
  const rows = Array.from(sch3Table.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tr');

  const slRow = rows.find((tr) => getCellText(tr).includes('Sanction Letter details'));
  assert.ok(slRow, 'Schedule III should include a Sanction Letter details row');
  const slText = getCellText(Array.from(slRow.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc')[2]);
  assert.ok(slText.includes('IN_LNPINS_FLOATING_BRE/FINNONE_55443322/ADAJAN ASC-/27-28'));
});
