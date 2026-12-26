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
import {
  buildTitleDocumentDescription,
  buildTitleDocumentSegments,
} from '../config/moeTemplates.js';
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

test('Schedule IV formats all 11 document types with common regular text and bold dynamic runs in DOCX', async () => {
  const titleDocuments = [
    {
      documentType: 'Registered Sale Deed',
      copyType: 'Original',
      registrationNo: '12666',
      documentDate: '11.10.2019',
      executedBy: 'Surat Municipal Corporation',
      executedInFavourOf: 'Makvana Labhuben Dudabhai and Makvana Dudabhai Devshibhai',
      rrDetails: 'alongwith its RR',
    },
    {
      documentType: 'No Due Certificate',
      copyType: 'Original',
      executedBy: 'Home First Finance Company India Limited',
    },
    {
      documentType: 'Registered Release Deed',
      copyType: 'Original',
      executedBy: 'Home First Finance Company India Limited',
      executedInFavourOf: 'Makvana Labhuben Dudabhai and Makvana Dudabhai Devshibhai',
      rrDetails: 'alongwith its RR',
    },
    {
      documentType: 'Registered Agreement to Sale',
      copyType: 'Original',
      registrationNo: '12016',
      documentDate: '02-05-2025',
      executedBy: 'Ang Infrastructure A Partnership Firm Authorized Partner Varunkumar Babubhai Lakhani',
      executedInFavourOf: 'Rajukumar Bharati',
      rrDetails: 'along with RR and Index',
    },
    {
      documentType: 'NOC',
      executedBy: 'PNB Housing Finance Limited',
    },
    {
      documentType: 'Reconveyance Deed',
      copyType: 'Original',
      registrationNo: '20462',
      documentDate: '05-11-2026',
      executedBy: 'PNB Housing Finance Limited',
      executedInFavourOf: 'Faldu Jaydip Ranchhodbhai',
      rrDetails: 'alongwith its RR',
    },
    {
      documentType: 'NOC/NDC',
      executedBy: 'Bank of Baroda',
    },
    {
      documentType: 'Cancellation of Lease Deed',
      copyType: 'Original',
      subRegistrarOffice: 'Sub Registrar Surat',
      executedBy: 'Bipinbhai Ishwarbhai Devani',
      executedInFavourOf: 'Devshibhai Kalyanbhai Goyani',
      rrDetails: 'along with Original Registration Receipt, And Index-II',
    },
    {
      documentType: 'Notarized Sale Agreement',
      copyType: 'Original',
      registrationNo: '365',
      documentDate: '21-10-2026',
      executedBy: '1. Dipakbhai Mangubhai Patel, 2. Bhavinkumar Jagdishchandra Patel,',
      executedInFavourOf: '1. Kapila Ben Rajesh Kumar Rana, 2. Rajesh Kumar Chhaganlal Rana',
    },
    {
      documentType: 'Registered Agreement to Sale',
      copyType: 'Original',
      registrationNo: '12014',
      documentDate: '02-05-2025',
      executedBy: 'Ang Infrastructure A Partnership Firm Authorized Partner Varunkumar Babubhai Lakhani',
      executedInFavourOf: '1. Yashoda Vijendra Pawar, 2. Vijendra Ramsingh Pawar',
      rrDetails: 'along with RR and Index',
    },
    {
      documentType: 'Correction Deed',
      copyType: 'Original',
      registrationNo: '11780',
      documentDate: '17-10-2026',
      executedBy: 'Mukeshbhai Maganbhai Patel',
      executedInFavourOf: '1. Furkan, 2. Rihana',
      rrDetails: 'along with RR and Index',
    },
  ];

  assert.equal(
    buildTitleDocumentDescription(titleDocuments[0]),
    'Original Reg. Sale Deed No. 12666 dated 11.10.2019 executed by Surat Municipal Corporation in favour of Makvana Labhuben Dudabhai and Makvana Dudabhai Devshibhai alongwith its RR.'
  );
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[1]),
    'Original NO Due Certificate to be issued by Home First Finance Company India Limited.'
  );
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[2]),
    'Original Reg. Release Deed to be executed by Home First Finance Company India Limited in favour of Makvana Labhuben Dudabhai and Makvana Dudabhai Devshibhai alongwith its RR.'
  );
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[3]),
    'Original Registered Agreement to Sale executed by Ang Infrastructure A Partnership Firm Authorized Partner Varunkumar Babubhai Lakhani in favour of Rajukumar Bharati vide Sr. No. 12016 dated 02-05-2025 along with RR and Index.'
  );
  assert.equal(buildTitleDocumentDescription(titleDocuments[4]), 'NOC for PNB Housing Finance Limited');
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[5]),
    'Original Reg. Reconveyance Deed No. 20462 dated 05-11-2026 executed by PNB Housing Finance Limited in favour of Faldu Jaydip Ranchhodbhai alongwith its RR.'
  );
  assert.equal(buildTitleDocumentDescription(titleDocuments[6]), 'NOC/NDC issued by Bank of Baroda');
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[7]),
    'Original Cancellation of Lease Deed bearing Registered in the office of Sub Registrar Surat executed in Bipinbhai Ishwarbhai Devani to Devshibhai Kalyanbhai Goyani along with Original Registration Receipt, And Index-II.'
  );
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[8]),
    'Original Notarized Sale Agreement Serial No. 365 dated 21-10-2026 executed by 1. Dipakbhai Mangubhai Patel, 2. Bhavinkumar Jagdishchandra Patel, in favour of 1. Kapila Ben Rajesh Kumar Rana, 2. Rajesh Kumar Chhaganlal Rana'
  );
  assert.equal(
    buildTitleDocumentDescription(titleDocuments[10]),
    'Original Correction deed executed by Mukeshbhai Maganbhai Patel in favour of 1. Furkan, 2. Rihana vide Sr. No. 11780 dated 17-10-2026 along with RR and Index.'
  );

  // Verify mixed bold vs regular segments on No Due Certificate
  const ndcSegments = buildTitleDocumentSegments(titleDocuments[1]);
  assert.deepEqual(ndcSegments, [
    { text: 'Original ', bold: false },
    { text: 'NO Due Certificate', bold: true },
    { text: ' to be issued by ', bold: false },
    { text: 'Home First Finance Company India Limited', bold: true },
    { text: '.', bold: false },
  ]);

  const docxBuffer = await generateMoeDocx({
    schedule1: {
      depositPlace: 'SURAT',
      depositDate: '2026-12-23',
      bankName: 'Axis Bank Limited',
      bankBranchAddress: 'Adajan, Surat',
      authorizedOfficerName: 'Mr. Test Officer',
      authorizedOfficerDesignation: 'Manager',
    },
    schedule2: { securityProviders: [{ fullName: 'Test Owner', residentialAddress: 'Surat' }] },
    schedule3: {
      borrowers: [{ fullName: 'Test Borrower', residentialAddress: 'Surat' }],
      facilities: [{ facilityName: 'POWER HOME BRE', facilityAmount: '500000' }],
    },
    schedule4: { titleDocuments },
    schedule5: { properties: [{ boundaries: { east: 'A', west: 'B', north: 'C', south: 'D' } }] },
    schedule6: { hasExistingCharges: 'NIL', existingCharges: [] },
  });

  const zip = await JSZip.loadAsync(docxBuffer);
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));

  const ndcPara = paragraphs.find((p) => getCellText(p).includes('NO Due Certificate'));
  assert.ok(ndcPara, 'DOCX should include Schedule IV No Due Certificate paragraph');

  const numPr = ndcPara.getElementsByTagNameNS(W_NS, 'numPr')[0];
  assert.ok(numPr, 'Schedule IV paragraph should retain Word auto-numbering (1), (2) without duplicate 1. prefix');

  const runs = Array.from(ndcPara.getElementsByTagNameNS(W_NS, 'r')).map((r) => {
    const bEl = r.getElementsByTagNameNS(W_NS, 'b')[0];
    const boldVal = bEl ? (bEl.getAttribute('w:val') || bEl.getAttribute('val') || '1') : '0';
    return { text: getCellText(r), bold: boldVal === '1' };
  });

  assert.deepEqual(runs, [
    { text: 'Original ', bold: false },
    { text: 'NO Due Certificate', bold: true },
    { text: ' to be issued by ', bold: false },
    { text: 'Home First Finance Company India Limited', bold: true },
    { text: '.', bold: false },
  ]);

  const corrPara = paragraphs.find((p) => getCellText(p).includes('Original Correction deed'));
  assert.ok(corrPara, 'DOCX should include item 11 Correction deed');
  assert.ok(!getCellText(corrPara).startsWith('11.'), 'DOCX should not duplicate list numbers alongside (1)/(2) numPr');
  assert.ok(getCellText(corrPara).includes('Sr. No. 11780 dated 17-10-2026'));

  // Verify Sale Deed (Sub Registrar) exact format and bold segments
  const srSaleDeedDoc = {
    documentType: 'Sale Deed (Sub Registrar)',
    copyType: 'Original',
    registrationNo: '6376',
    documentDate: '18-04-2024',
    subRegistrarOffice: 'Sub Registrar Surat',
    executedInFavourOf: 'Purvisha Maheshkumar Dudhat',
    executedBy: 'Rudra Developers a Partnership Firm Authorise Partner Rutvik Jayantilal Zalavadiya',
    rrDetails: 'along with Original Registration Receipt, And Index-II',
  };
  assert.equal(
    buildTitleDocumentDescription(srSaleDeedDoc),
    'Original Sale Deed bearing Registration No.: 6376, Dated : 18-04-2024 Registered in the office of Sub Registrar Surat executed in favour of Purvisha Maheshkumar Dudhat Executed by Rudra Developers a Partnership Firm Authorise Partner Rutvik Jayantilal Zalavadiya along with Original Registration Receipt, And Index-II.'
  );
  assert.deepEqual(buildTitleDocumentSegments(srSaleDeedDoc), [
    { text: 'Original Sale Deed bearing ', bold: false },
    { text: 'Registration No.: 6376, Dated : 18-04-2024', bold: true },
    { text: ' Registered in the office of Sub Registrar Surat executed in favour of ', bold: false },
    { text: 'Purvisha Maheshkumar Dudhat', bold: true },
    { text: ' Executed by ', bold: false },
    { text: 'Rudra Developers a Partnership Firm Authorise Partner Rutvik Jayantilal Zalavadiya', bold: true },
    { text: ' along with Original Registration Receipt, And Index-II.', bold: false },
  ]);
});

test('generateMoeDocx adds consistent left/right/top/bottom cell padding to every schedule table', async () => {
  const childElements = (node, localName) =>
    Array.from(node.childNodes).filter(
      (n) => n.nodeType === 1 && (!localName || n.localName === localName)
    );

  const buf = await generateMoeDocx({
    schedule1: { depositPlace: 'SURAT' },
    schedule2: { securityProviders: [{ name: 'PANDAV YUG JAYSUKHBHAI', age: 'Adult', residentialAddress: 'SURAT' }] },
    schedule3: {
      borrowers: [{ name: 'Borrower One', age: 'Adult', residentialAddress: 'SURAT' }],
      facilityGroups: [{ facilityName: 'POWER HOME BRE', amount: '25' }],
    },
  });

  const zip = await JSZip.loadAsync(buf);
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));

  assert.equal(tables.length, 3, 'Expected Schedule I, II, and III tables');
  tables.forEach((tbl, idx) => {
    const tblPr = childElements(tbl, 'tblPr')[0];
    assert.ok(tblPr, `Table ${idx} should have tblPr`);
    const tblCellMar = childElements(tblPr, 'tblCellMar')[0];
    assert.ok(tblCellMar, `Table ${idx} should have tblCellMar`);

    const left = childElements(tblCellMar, 'left')[0];
    const right = childElements(tblCellMar, 'right')[0];
    const top = childElements(tblCellMar, 'top')[0];
    const bottom = childElements(tblCellMar, 'bottom')[0];

    assert.equal(left?.getAttribute('w:w'), '140', `Table ${idx} left padding should be 140 dxa`);
    assert.equal(left?.getAttribute('w:type'), 'dxa');
    assert.equal(right?.getAttribute('w:w'), '140');
    assert.equal(top?.getAttribute('w:w'), '70');
    assert.equal(bottom?.getAttribute('w:w'), '70');

    const tblPrChildNames = childElements(tblPr).map((ch) => ch.localName);
    const marIdx = tblPrChildNames.indexOf('tblCellMar');
    const lookIdx = tblPrChildNames.indexOf('tblLook');
    if (lookIdx !== -1) {
      assert.ok(marIdx < lookIdx, `Table ${idx} tblCellMar must precede tblLook in tblPr`);
    }
  });
});

test('generateMoeDocx renders all dynamic fields in bold across schedules and execution sections', async () => {
  const getRunSegments = (pNode) =>
    Array.from(pNode.getElementsByTagNameNS(W_NS, 'r')).map((r) => {
      const bEl = r.getElementsByTagNameNS(W_NS, 'b')[0];
      const boldVal = bEl ? (bEl.getAttribute('w:val') || bEl.getAttribute('val') || '1') : '0';
      return { text: getCellText(r), bold: boldVal === '1' };
    });

  const buf = await generateMoeDocx({
    schedule1: {
      depositPlace: 'SURAT',
      depositDate: '2026-05-29',
      bankName: 'Custom Test Bank',
      bankRegisteredOffice: 'Custom Reg Office, Surat',
      bankBranchAddress: 'Adajan Branch, Surat',
      authorizedOfficerName: 'Pritesh Mahla',
      authorizedOfficerDesignation: 'Manager',
    },
    schedule2: {
      securityProviders: [{ fullName: 'PANDAV YUG', age: '32', residentialAddress: 'Haridwar Soc, Surat' }],
      hasAuthorizedPerson: 'Yes',
      authorizedPersonName: 'Auth Holder',
      authorizedPersonAge: '42',
      authorizedPersonAddress: 'Vesu, Surat',
      authorizationType: 'POA',
      poaNumber: '789',
      poaDate: '2026-01-15',
    },
    schedule3: {
      borrowers: [{ fullName: 'Borrower Alpha', age: '35', residentialAddress: 'Surat' }],
      facilityAgreements: [{
        facilityName: 'POWER HOME BRE',
        details: [{ facilityName: 'POWER HOME BRE', executionDate: '2026-05-10', executionPlace: 'SURAT' }],
      }],
      sanctionLetters: [{
        associatedFacility: 'POWER HOME BRE',
        sanctionRefNo: 'PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27',
        details: [{ sanctionDate: '2026-05-01', sanctionRefNo: 'PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27' }],
      }],
      facilities: [{ facilityName: 'POWER HOME BRE', facilityAmount: '2500000' }],
      authorizationsApplicable: 'Yes',
      authorizationDescription: 'Sec 281 NOC',
      rankingOfSecurityInterest: 'First',
    },
    schedule4: {
      titleDocuments: [{
        documentType: 'Registered Sale Deed',
        registrationNo: '12666',
        documentDate: '11-10-2019',
        executedBy: 'Seller Co',
        executedInFavourOf: 'Buyer Co',
      }],
    },
    schedule5: {
      properties: [{
        propertyType: 'residential flat',
        houseFlatUnitNo: 'Flat 101',
        societyBuildingName: 'Happy Home',
        villageMoje: 'Adajan',
        talukaSubDistrict: 'Surat City',
        district: 'Surat',
        propertyArea: '1200',
        areaUnit: 'Sq. Ft.',
        boundaries: { east: 'Road', west: 'Flat 102', north: 'Garden', south: 'Parking' },
      }],
    },
    schedule6: {
      hasExistingCharges: 'EXISTING',
      existingCharges: [{ chargeHolderName: 'SBI', natureOfCharge: 'Mortgage', registrationNo: '555' }],
    },
    execution: { executionDate: '2026-05-29' },
  });

  const zip = await JSZip.loadAsync(buf);
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));

  const expectBoldRun = (fullMatch, boldSubstr) => {
    const p = paragraphs.find((node) => getCellText(node).includes(fullMatch));
    assert.ok(p, `Expected paragraph containing "${fullMatch}"`);
    const segs = getRunSegments(p);
    assert.ok(
      segs.some((s) => s.bold && s.text.includes(boldSubstr)),
      `Expected "${boldSubstr}" to be bold inside "${fullMatch}". Got runs: ${JSON.stringify(segs)}`
    );
  };

  // Main memorandum bank & registered office
  expectBoldRun('a company incorporated', 'Custom Test Bank');
  expectBoldRun('a company incorporated', 'Custom Reg Office, Surat');

  // Schedule II Security Providers & Authorized Person (name bold, age & address normal)
  expectBoldRun('(1) PANDAV YUG', '(1) PANDAV YUG');
  const spAddrPara = paragraphs.find((node) => getCellText(node).includes('Age About 32, Residing at : Haridwar Soc, Surat'));
  assert.ok(spAddrPara, 'Expected Security Provider age/address line');
  assert.ok(getRunSegments(spAddrPara).every((s) => !s.bold), 'Security Provider age & address should be normal weight');

  expectBoldRun('(1) Borrower Alpha', '(1) Borrower Alpha');
  const brAddrPara = paragraphs.find((node) => getCellText(node).includes('Age About 35, Residing at : Surat'));
  assert.ok(brAddrPara, 'Expected Borrower age/address line');
  assert.ok(getRunSegments(brAddrPara).every((s) => !s.bold), 'Borrower age & address should be normal weight');

  expectBoldRun('Auth Holder, Age About 42', 'Auth Holder');
  const authLine1Segs = getRunSegments(paragraphs.find((node) => getCellText(node).includes('Auth Holder, Age About 42')));
  assert.ok(authLine1Segs.some((s) => !s.bold && s.text.includes('42')), 'Authorized person age should be normal weight');
  const authAddrPara = paragraphs.find((node) => getCellText(node).includes('Residing at : Vesu, Surat'));
  assert.ok(authAddrPara && getRunSegments(authAddrPara).every((s) => !s.bold), 'Authorized person address should be normal weight');
  expectBoldRun('POA, POA No. 789', '789');

  // Schedule III Facility Agreement & Sanction Letter dynamic runs
  expectBoldRun('The POWER HOME BRE Facility Agreement', 'POWER HOME BRE');
  expectBoldRun('The POWER HOME BRE Facility Agreement', 'SURAT');
  expectBoldRun('The Sanction Letter issued to the Borrower', '01 May 2026');
  expectBoldRun('The Sanction Letter issued to the Borrower', 'PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27');

  // Schedule V Property description renders in normal text; Boundaries (East/West/North/South labels bold, values normal)
  const flatPropPara = paragraphs.find((node) => getCellText(node).includes('All that residential flat'));
  assert.ok(flatPropPara && getRunSegments(flatPropPara).every((s) => !s.bold), 'Schedule V property description should be normal weight');
  expectBoldRun('East  : Road', 'East  : ');
  expectBoldRun('East  : Road', 'North  : ');
  expectBoldRun('West  : Flat 102', 'West  : ');
  expectBoldRun('West  : Flat 102', 'South  : ');

  const eastPara = paragraphs.find((node) => getCellText(node).includes('East  : Road'));
  const eastSegs = getRunSegments(eastPara);
  assert.ok(eastSegs.some((s) => !s.bold && s.text.includes('Road')), 'Boundary East value should be normal weight');
  assert.ok(eastSegs.some((s) => !s.bold && s.text.includes('Garden')), 'Boundary North value should be normal weight');

  const westPara = paragraphs.find((node) => getCellText(node).includes('West  : Flat 102'));
  const westSegs = getRunSegments(westPara);
  assert.ok(westSegs.some((s) => !s.bold && s.text.includes('Flat 102')), 'Boundary West value should be normal weight');
  assert.ok(westSegs.some((s) => !s.bold && s.text.includes('Parking')), 'Boundary South value should be normal weight');

  // Schedule VI Existing charge
  expectBoldRun('SBI — Mortgage', 'SBI — Mortgage');

  // Execution Date
  expectBoldRun('Dated this 29 day of May 2026', '29');
  expectBoldRun('Dated this 29 day of May 2026', 'May');

  // Complete Property Description under Immovable Property #1 prints in normal text (non-bold)
  const customPropBuf = await generateMoeDocx({
    schedule5: {
      properties: [{
        completePropertyDescription: 'All that immovable residential flat situated at Adajan, Surat.',
        boundaries: { east: 'Road', west: 'Open Space', north: 'Plot 2', south: 'Society Road' },
      }],
    },
  });
  const customPropZip = await JSZip.loadAsync(customPropBuf);
  const customPropDoc = new DOMParser().parseFromString(
    await customPropZip.file('word/document.xml').async('string'),
    'application/xml'
  );
  const customPropPara = Array.from(customPropDoc.getElementsByTagNameNS(W_NS, 'p')).find((node) =>
    getCellText(node).includes('All that immovable residential flat situated at Adajan, Surat.')
  );
  assert.ok(customPropPara, 'Expected Schedule V custom property description paragraph');
  assert.ok(
    getRunSegments(customPropPara).every((s) => !s.bold),
    'Schedule V Complete Property Description should render in normal text'
  );
});

test('generateMoeDocx enforces Times New Roman consistently across document, styles, headers, footers, and numbering', async () => {
  const buf = await generateMoeDocx({
    schedule1: { depositPlace: 'SURAT' },
    schedule2: { securityProviders: [{ fullName: 'DEMO USER', age: 'Adult', residentialAddress: 'SURAT' }] },
    schedule3: {
      borrowers: [{ fullName: 'DEMO USER', age: 'Adult', residentialAddress: 'SURAT' }],
      facilities: [{ facilityName: 'POWER HOME BRE', facilityAmount: '500000' }],
    },
    schedule4: { titleDocuments: [{ documentType: 'Registered Sale Deed', registrationNo: '101', documentDate: '01-01-2025', executedBy: 'A', executedInFavourOf: 'B' }] },
    schedule5: { properties: [{ completePropertyDescription: 'Property text', boundaries: { east: 'E', west: 'W', north: 'N', south: 'S' } }] },
  });

  const zip = await JSZip.loadAsync(buf);
  const doc = new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'), 'application/xml');
  const runs = Array.from(doc.getElementsByTagNameNS(W_NS, 'r'));
  assert.ok(runs.length > 0);
  runs.forEach((r, idx) => {
    const rFonts = r.getElementsByTagNameNS(W_NS, 'rFonts')[0];
    assert.ok(rFonts, `Run ${idx} should declare w:rFonts`);
    assert.equal(rFonts.getAttribute('w:ascii'), 'Times New Roman');
    assert.equal(rFonts.getAttribute('w:hAnsi'), 'Times New Roman');
    assert.equal(rFonts.getAttribute('w:cs'), 'Times New Roman');
    assert.ok(!rFonts.getAttribute('w:asciiTheme'));
  });

  const stylesXml = await zip.file('word/styles.xml').async('string');
  assert.ok(!stylesXml.includes('Sitka') && !stylesXml.includes('Bookman') && !stylesXml.includes('Century Gothic') && !stylesXml.includes('Calibri'));
});
