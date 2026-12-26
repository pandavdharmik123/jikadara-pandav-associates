/**
 * Reusable Template & Field-Mapping Configuration for Mortgage Filing (MOE Builder)
 * Completely independent from Surfacy Case Filing.
 */

import {
  MOE_FACILITY_OPTIONS,
  getSanctionRefByFacilityName,
} from './moeFacilities.js';

export { MOE_FACILITY_OPTIONS };

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n) {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ''}`.trim();
}

function threeDigitsToWords(n) {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ').trim();
}

/**
 * Reliable Indian Numbering System converter (Crore, Lakh, Thousand, Hundred).
 * Example: 1476023 -> "Fourteen Lakh Seventy Six Thousand Twenty Three Rupees Only"
 */
export function numberToIndianRupeesWords(amountInput) {
  const num = Math.round(Number(String(amountInput ?? '').replace(/[^0-9.-]/g, '')));
  if (!Number.isFinite(num) || num <= 0) return 'Zero Rupees Only';

  let n = num;
  const parts = [];

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  if (crore > 0) parts.push(`${numberToIndianRupeesWordsRaw(crore)} Crore`);

  const lakh = Math.floor(n / 100000);
  n %= 100000;
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);

  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);

  if (n > 0) parts.push(threeDigitsToWords(n));

  return `${parts.join(' ').trim()} Rupees Only`;
}

function numberToIndianRupeesWordsRaw(n) {
  if (n < 100) return twoDigitsToWords(n);
  if (n < 1000) return threeDigitsToWords(n);
  const parts = [];
  const lakh = Math.floor(n / 100000);
  let rem = n % 100000;
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rem > 0) parts.push(threeDigitsToWords(rem));
  return parts.join(' ').trim();
}

export function formatIndianAmount(val) {
  const num = Math.round(Number(String(val ?? '').replace(/[^0-9.-]/g, '')));
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN');
}

export const TITLE_DOCUMENT_DEFAULT_RR = {
  'Registered Sale Deed': 'alongwith its RR',
  'Sale Deed (Sub Registrar)': 'along with Original Registration Receipt, And Index-II',
  'No Due Certificate': '',
  'Registered Release Deed': 'alongwith its RR',
  'Registered Agreement to Sale': 'along with RR and Index',
  NOC: '',
  'Reconveyance Deed': 'alongwith its RR',
  'NOC/NDC': '',
  'Cancellation of Lease Deed': 'along with Original Registration Receipt, And Index-II',
  'Notarized Sale Agreement': '',
  'Correction Deed': 'along with RR and Index',
  'Power of Attorney': '',
  Other: '',
};

export const TITLE_DOCUMENT_TYPES = Object.keys(TITLE_DOCUMENT_DEFAULT_RR);

const DEFAULT_RR_SET = new Set(Object.values(TITLE_DOCUMENT_DEFAULT_RR));

export function getDefaultRrForDocumentType(documentType) {
  return TITLE_DOCUMENT_DEFAULT_RR[documentType] ?? '';
}

export function isDefaultRrValue(val) {
  return DEFAULT_RR_SET.has(String(val || '').trim());
}

function pushSegment(segments, text, bold = false) {
  if (!text) return;
  const last = segments[segments.length - 1];
  if (last && last.bold === bold) {
    last.text += text;
  } else {
    segments.push({ text, bold });
  }
}

function cleanTrailDot(str) {
  return String(str || '').trim().replace(/\.+$/, '');
}

/**
 * Returns [{ text, bold }] segments for Schedule IV Title Documents so both
 * the form preview and DOCX generator render common text in normal weight and
 * dynamic values in bold identically.
 */
export function buildTitleDocumentSegments(doc = {}) {
  const copyPrefix = doc.copyType === 'Certified Copy' ? 'Certified Copy of ' : 'Original ';
  const docType = doc.documentType || 'Registered Sale Deed';
  const regNo = (doc.registrationNo || '').trim();
  const oldReg = (doc.oldRegistrationNo || '').trim();
  const docDate = (doc.documentDate || '').trim();
  const oldDate = (doc.oldDocumentDate || '').trim();
  const executedBy = (doc.executedBy || '').trim();
  const executedInFavourOf = (doc.executedInFavourOf || '').trim();
  const poaHolder = (doc.poaHolder || '').trim();
  const subRegistrarOffice = (doc.subRegistrarOffice || '').trim() || 'Sub Registrar Surat';
  const remarks = (doc.remarks || '').trim();

  const hasCustomRr = doc.rrDetails !== undefined;
  const rawRr = hasCustomRr ? (doc.rrDetails || '').trim() : getDefaultRrForDocumentType(docType);
  const rrClean = cleanTrailDot(rawRr);
  const rrPart = rrClean ? ` ${rrClean}` : '';

  const regPart = oldReg ? `${regNo} (Old Reg. No. ${oldReg})` : regNo;
  const datePart = oldDate ? `${docDate} (Old Date: ${oldDate})` : docDate;
  const numberDateText = [regPart, datePart ? `dated ${datePart}` : ''].filter(Boolean).join(' ').trim();

  const segments = [];

  if (doc.manualDescriptionOverride && (doc.customDescription || '').trim()) {
    pushSegment(segments, doc.customDescription.trim(), true);
    return segments;
  }

  if (docType === 'No Due Certificate') {
    pushSegment(segments, copyPrefix, false);
    pushSegment(segments, 'NO Due Certificate', true);
    if (executedBy) {
      pushSegment(segments, ' to be issued by ', false);
      pushSegment(segments, executedBy, true);
    }
    if (remarks) pushSegment(segments, ` - ${remarks}`, false);
    pushSegment(segments, '.', false);
    return segments;
  }

  if (docType === 'NOC') {
    if (doc.copyType === 'Certified Copy') pushSegment(segments, 'Certified Copy of ', false);
    pushSegment(segments, 'NOC', false);
    if (executedBy) {
      pushSegment(segments, ' for ', false);
      pushSegment(segments, executedBy, true);
    }
    if (remarks) pushSegment(segments, ` - ${remarks}`, false);
    return segments;
  }

  if (docType === 'NOC/NDC') {
    pushSegment(segments, 'NOC/NDC issued by ', false);
    if (executedBy) pushSegment(segments, executedBy, true);
    if (remarks) pushSegment(segments, ` - ${remarks}`, false);
    return segments;
  }

  if (docType === 'Registered Release Deed') {
    pushSegment(segments, `${copyPrefix}Reg. Release Deed`, false);
    if (numberDateText) {
      pushSegment(segments, ' No. ', false);
      pushSegment(segments, numberDateText, true);
    }
    pushSegment(segments, ' to be executed by ', false);
    pushSegment(segments, executedBy, true);
    if (poaHolder) {
      pushSegment(segments, ' Through their power of attorney holder ', false);
      pushSegment(segments, poaHolder, true);
    }
    pushSegment(segments, ' in favour of ', false);
    pushSegment(segments, executedInFavourOf, true);
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Registered Agreement to Sale') {
    pushSegment(segments, `${copyPrefix}Registered Agreement to Sale executed by `, false);
    pushSegment(segments, executedBy, true);
    if (poaHolder) {
      pushSegment(segments, ' Through their power of attorney holder ', false);
      pushSegment(segments, poaHolder, true);
    }
    pushSegment(segments, ' in favour of ', false);
    pushSegment(segments, executedInFavourOf, true);
    if (numberDateText) {
      pushSegment(segments, ' vide ', false);
      pushSegment(segments, `Sr. No. ${numberDateText}`, true);
    }
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Correction Deed') {
    pushSegment(segments, `${copyPrefix}Correction deed executed by `, false);
    pushSegment(segments, executedBy, true);
    if (poaHolder) {
      pushSegment(segments, ' Through their power of attorney holder ', false);
      pushSegment(segments, poaHolder, true);
    }
    pushSegment(segments, ' in favour of ', false);
    pushSegment(segments, executedInFavourOf, true);
    if (numberDateText) {
      pushSegment(segments, ' vide ', false);
      pushSegment(segments, `Sr. No. ${numberDateText}`, true);
    }
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Cancellation of Lease Deed') {
    pushSegment(segments, `${copyPrefix}Cancellation of Lease Deed bearing `, false);
    if (numberDateText) {
      pushSegment(segments, 'No. ', false);
      pushSegment(segments, numberDateText, true);
      pushSegment(segments, ' ', false);
    }
    pushSegment(segments, `Registered in the office of ${subRegistrarOffice} executed in `, false);
    pushSegment(segments, executedBy, true);
    pushSegment(segments, ' to ', false);
    pushSegment(segments, executedInFavourOf, true);
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Notarized Sale Agreement') {
    pushSegment(segments, `${copyPrefix}Notarized Sale Agreement Serial No. `, false);
    pushSegment(segments, numberDateText, true);
    pushSegment(segments, ' executed by ', false);
    pushSegment(segments, executedBy, true);
    if (poaHolder) {
      pushSegment(segments, ' Through their power of attorney holder ', false);
      pushSegment(segments, poaHolder, true);
    }
    pushSegment(segments, ' in favour of ', false);
    pushSegment(segments, executedInFavourOf, true);
    if (rrPart) pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Reconveyance Deed') {
    pushSegment(segments, `${copyPrefix}Reg. Reconveyance Deed No. `, false);
    pushSegment(segments, numberDateText, true);
    pushSegment(segments, ' executed by ', false);
    pushSegment(segments, executedBy, true);
    if (poaHolder) {
      pushSegment(segments, ' Through their power of attorney holder ', false);
      pushSegment(segments, poaHolder, true);
    }
    pushSegment(segments, ' in favour of ', false);
    pushSegment(segments, executedInFavourOf, true);
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Power of Attorney') {
    pushSegment(segments, `${copyPrefix}Power of Attorney No. `, false);
    pushSegment(segments, numberDateText, true);
    pushSegment(segments, ' executed by ', false);
    pushSegment(segments, executedBy, true);
    pushSegment(segments, ' in favour of ', false);
    pushSegment(segments, executedInFavourOf, true);
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  if (docType === 'Other') {
    if (remarks) {
      pushSegment(segments, remarks, true);
    } else {
      pushSegment(segments, copyPrefix, false);
      if (numberDateText) pushSegment(segments, numberDateText, true);
      if (executedBy) {
        pushSegment(segments, ' executed by ', false);
        pushSegment(segments, executedBy, true);
      }
      if (executedInFavourOf) {
        pushSegment(segments, ' in favour of ', false);
        pushSegment(segments, executedInFavourOf, true);
      }
      if (rrPart) pushSegment(segments, `${rrPart}.`, false);
    }
    return segments;
  }

  if (docType === 'Sale Deed (Sub Registrar)') {
    const regDateParts = [
      regPart ? `Registration No.: ${regPart}` : '',
      datePart ? `Dated : ${datePart}` : '',
    ].filter(Boolean).join(', ');
    pushSegment(segments, `${copyPrefix}Sale Deed bearing `, false);
    if (regDateParts) pushSegment(segments, regDateParts, true);
    pushSegment(segments, ` Registered in the office of ${subRegistrarOffice} executed in favour of `, false);
    pushSegment(segments, executedInFavourOf, true);
    pushSegment(segments, ' Executed by ', false);
    pushSegment(segments, executedBy, true);
    if (poaHolder) {
      pushSegment(segments, ' Through their power of attorney holder ', false);
      pushSegment(segments, poaHolder, true);
    }
    pushSegment(segments, `${rrPart}.`, false);
    return segments;
  }

  // Registered Sale Deed (default)
  pushSegment(segments, `${copyPrefix}Reg. Sale Deed No. `, false);
  pushSegment(segments, numberDateText, true);
  pushSegment(segments, ' executed by ', false);
  pushSegment(segments, executedBy, true);
  if (poaHolder) {
    pushSegment(segments, ' Through their power of attorney holder ', false);
    pushSegment(segments, poaHolder, true);
  }
  pushSegment(segments, ' in favour of ', false);
  pushSegment(segments, executedInFavourOf, true);
  pushSegment(segments, `${rrPart}.`, false);
  return segments;
}

export function buildTitleDocumentDescription(doc = {}) {
  return buildTitleDocumentSegments(doc)
    .map((s) => s.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMoePropertySegments(prop = {}) {
  if ((prop.completePropertyDescription || '').trim()) {
    return [{ text: prop.completePropertyDescription.trim(), bold: false }];
  }

  const propType = (prop.propertyType || 'residential house property').trim();
  const plotNo = (prop.plotNo || '').trim();
  const houseNo = (prop.houseFlatUnitNo || '').trim();
  const society = (prop.societyBuildingName || '').trim();
  const landArea = (prop.landArea || '').trim();
  const surveyNo = (prop.revenueSurveyNo || prop.surveyNo || '').trim();
  const blockNo = (prop.blockNo || '').trim();
  const village = (prop.villageMoje || '').trim();
  const taluka = (prop.talukaSubDistrict || '').trim();
  const district = (prop.district || '').trim();
  const propArea = (prop.propertyArea || '').trim();
  const areaUnit = (prop.areaUnit || 'Sq. Yards').trim();

  const segments = [];
  pushSegment(segments, 'All that ', false);
  pushSegment(segments, propType, false);
  if (houseNo) {
    pushSegment(segments, ' bearing ', false);
    pushSegment(segments, houseNo, false);
  }
  if (plotNo) {
    pushSegment(segments, ' constructed upon Plot No. ', false);
    pushSegment(segments, plotNo, false);
    pushSegment(segments, ',', false);
  }
  if (society) {
    pushSegment(segments, ' out of the plots situated in the society known as "', false);
    pushSegment(segments, society, false);
    pushSegment(segments, '",', false);
  }
  if (landArea) {
    pushSegment(segments, ' planned on the non-agricultural land admeasuring ', false);
    pushSegment(segments, landArea, false);
  }
  if (surveyNo || blockNo) {
    pushSegment(segments, ' bearing ', false);
    if (surveyNo) {
      pushSegment(segments, 'Revenue Survey Nos. ', false);
      pushSegment(segments, surveyNo, false);
      if (blockNo) pushSegment(segments, ', ', false);
    }
    if (blockNo) {
      pushSegment(segments, 'Block No. ', false);
      pushSegment(segments, blockNo, false);
    }
    pushSegment(segments, ',', false);
  }
  if (village || taluka || district) {
    pushSegment(segments, ' ', false);
    const locEntries = [
      village ? ['situated at Moje Village ', village] : null,
      taluka ? ['Sub-District Taluka ', taluka] : null,
      district ? ['District ', district] : null,
    ].filter(Boolean);
    locEntries.forEach(([label, val], idx) => {
      if (idx > 0) pushSegment(segments, ', ', false);
      pushSegment(segments, label, false);
      pushSegment(segments, val, false);
    });
    pushSegment(segments, ',', false);
  }
  if (propArea) {
    pushSegment(segments, ' having an area of ', false);
    pushSegment(segments, `${propArea} ${areaUnit}`, false);
    pushSegment(segments, ',', false);
  }
  pushSegment(
    segments,
    ' together with all internal and external rights, easements, and appurtenances attached thereto in its entirety.',
    false
  );
  return segments;
}

export function buildMoePropertyDescription(prop = {}) {
  return buildMoePropertySegments(prop)
    .map((s) => s.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export const MOE_SECTIONS = [
  { id: 'schedule1', number: 1, title: 'Schedule I – Deposit & Bank', shortTitle: 'Deposit & Bank' },
  { id: 'schedule2', number: 2, title: 'Schedule II – Security Provider', shortTitle: 'Security Provider' },
  { id: 'schedule3', number: 3, title: 'Schedule III – Borrower & Facilities', shortTitle: 'Borrower & Facilities' },
  { id: 'schedule4', number: 4, title: 'Schedule IV – List of Title Documents', shortTitle: 'Title Documents' },
  { id: 'schedule5', number: 5, title: 'Schedule V – Immovable Property', shortTitle: 'Property Details' },
  { id: 'schedule6', number: 6, title: 'Schedule VI – Existing Charges', shortTitle: 'Existing Charges' },
  { id: 'clauses', number: 7, title: 'Legal Declarations & Conditional Clauses', shortTitle: 'Legal Clauses' },
  { id: 'execution', number: 8, title: 'Signatures, Photos & Execution', shortTitle: 'Signatures & Photos' },
];

export const MOE_CONDITIONAL_CLAUSES = [
  {
    id: 'sec180_companies_act',
    title: 'Section 180(1)(a) Companies Act, 2013 Resolution',
    clauseRef: 'Main Memorandum – Paragraph P[36]',
    condition: 'Applicable when Security Provider is a Company under Companies Act, 2013.',
    originalText: 'The shareholders have at its general meeting/ extra ordinary general meeting duly passed a resolution under Section 180(1) (a) of the Companies Act, 2013 authorising creation of the mortgage over the Immovable Properties in favour of the Bank...',
  },
  {
    id: 'sec281_income_tax',
    title: 'Section 281 Income-Tax Permission / Clearance',
    clauseRef: 'Schedule III – Authorizations & Clearances',
    condition: 'Applicable when prior permission under Section 281 of Income-tax Act, 1961 is obtained or required.',
    originalText: 'Description of authorizations and clearances (Section 281 permission, NOC, approvals)',
  },
  {
    id: 'authorized_person_deposit',
    title: 'Authorized Person / POA Deposit Declaration',
    clauseRef: 'Main Memorandum & Schedule II (Sr. No. 2 & 3)',
    condition: 'Applicable when title deeds are deposited by an authorized representative / POA holder instead of the Security Provider personally.',
    originalText: 'Details of the person authorized on behalf of the Security Provider(s) to deposit the title deed & POA/Resolution details.',
  },
  {
    id: 'existing_charges_disclosure',
    title: 'Prior / Existing Charges Disclosure',
    clauseRef: 'Schedule VI',
    condition: 'Must match whether existing charges/encumbrances exist or NIL.',
    originalText: 'Details of the existing charges/ security interest on the immovable properties',
  },
];

export const MOE_AXIS_DEFAULT_BANK = {
  bankName: 'Axis Bank Limited',
  bankShortName: 'Axis Bank Ltd',
  registeredOfficeAddress: '‘Trishul’, 3rd Floor, Opposite Samartheshwar Temple, Law Garden, Ellis Bridge, Ahmedabad – 380 006',
  defaultBranchAddress: 'AXIS Bank Limited, Shop No. C-102 & 103, 1st Floor, Sapphire Business Hub, Near Madhuvan Circle, L P Savani School Road, Adajan, Surat – 395009.',
  defaultPlace: 'SURAT',
};

export const MOE_FIELD_MAPPING = [
  { fieldId: 'schedule1.depositPlace', name: 'depositPlace', label: 'Place of Deposit', section: 'schedule1', type: 'text', required: true, defaultValue: 'SURAT', docLocation: 'Memorandum Opening, Schedule I Sr.1, Clause 11', occurrences: 3, repeatable: false, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule1.depositDate', name: 'depositDate', label: 'Date of Deposit of Title Deeds', section: 'schedule1', type: 'date', required: true, defaultValue: '', docLocation: 'Memorandum Opening, Schedule I Sr.2, Execution Date', occurrences: 3, repeatable: false, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule1.bankName', name: 'bankName', label: 'Bank Name', section: 'schedule1', type: 'text', required: true, defaultValue: 'Axis Bank Limited', docLocation: 'Memorandum Opening, Schedule I, Schedule III, Bank Officer Block', occurrences: 4, repeatable: false, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule1.bankBranchAddress', name: 'bankBranchAddress', label: 'Bank Branch Address', section: 'schedule1', type: 'textarea', required: true, defaultValue: MOE_AXIS_DEFAULT_BANK.defaultBranchAddress, docLocation: 'Schedule I Sr.3', occurrences: 1, repeatable: false, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule1.authorizedOfficerName', name: 'authorizedOfficerName', label: 'Authorized Bank Officer Name', section: 'schedule1', type: 'text', required: true, defaultValue: '', docLocation: 'Schedule I Sr.4, Signature Block, Photo Block', occurrences: 3, repeatable: false, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule1.authorizedOfficerDesignation', name: 'authorizedOfficerDesignation', label: 'Authorized Officer Designation', section: 'schedule1', type: 'text', required: true, defaultValue: 'Manager', docLocation: 'Schedule I Sr.4, Signature Block, Photo Block', occurrences: 3, repeatable: false, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule2.securityProviders', name: 'securityProviders', label: 'Security Providers', section: 'schedule2', type: 'array', required: true, defaultValue: [], docLocation: 'Schedule II Sr.1, Signature Block, Photo/Thumb Block', occurrences: 3, repeatable: true, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule3.borrowers', name: 'borrowers', label: 'Borrowers', section: 'schedule3', type: 'array', required: true, defaultValue: [], docLocation: 'Schedule III Sr.1 & Sr.2', occurrences: 2, repeatable: true, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule3.facilities', name: 'facilities', label: 'Financial Facilities', section: 'schedule3', type: 'array', required: true, defaultValue: [], docLocation: 'Schedule III Facilities Table', occurrences: 1, repeatable: true, conditionallyRequired: false, autoCalculated: true },
  { fieldId: 'schedule4.titleDocuments', name: 'titleDocuments', label: 'List of Title Documents', section: 'schedule4', type: 'array', required: true, defaultValue: [], docLocation: 'Schedule IV', occurrences: 1, repeatable: true, conditionallyRequired: false, autoCalculated: false },
  { fieldId: 'schedule5.properties', name: 'properties', label: 'Immovable Properties', section: 'schedule5', type: 'array', required: true, defaultValue: [], docLocation: 'Schedule V', occurrences: 1, repeatable: true, conditionallyRequired: false, autoCalculated: false },
];

export const REGISTERED_MOE_AXIS_TEMPLATE = {
  templateKey: 'registered_moe_axis_first_deposit_v1',
  name: 'Registered MOE – First Time Deposit – Axis Bank',
  description: '5-page Memorandum of Agreement (First Time Deposit) for creation of mortgage by way of deposit of title deeds with Schedules I–VI and Photo/Signature blocks.',
  fileName: 'registered-moe-axis-first-deposit.docx',
  version: '1.0.0',
  isActive: true,
  bankDefaults: MOE_AXIS_DEFAULT_BANK,
  sections: MOE_SECTIONS,
  fieldMapping: MOE_FIELD_MAPPING,
  conditionalClauses: MOE_CONDITIONAL_CLAUSES,
};

export function createEmptyMoeFormData(bankDefaults = MOE_AXIS_DEFAULT_BANK) {
  return {
    schedule1: {
      depositPlace: bankDefaults.defaultPlace || 'SURAT',
      depositDate: '',
      bankName: bankDefaults.bankName || 'Axis Bank Limited',
      bankShortName: bankDefaults.bankShortName || 'Axis Bank Ltd',
      bankRegisteredOffice: bankDefaults.registeredOfficeAddress || MOE_AXIS_DEFAULT_BANK.registeredOfficeAddress,
      bankBranchAddress: bankDefaults.defaultBranchAddress || MOE_AXIS_DEFAULT_BANK.defaultBranchAddress,
      authorizedOfficerName: '',
      authorizedOfficerDesignation: 'Manager',
    },
    schedule2: {
      securityProviders: [
        {
          id: 'sp-1',
          fullName: '',
          age: 'Adult',
          address: '',
          residentialAddress: '',
          personType: 'Individual',
          signatureImage: '',
          photoImage: '',
          thumbImage: '',
        },
      ],
      hasAuthorizedPerson: 'No',
      authorizedPersonName: 'NA',
      authorizedPersonAge: '',
      authorizedPersonAddress: '',
      authorizationType: 'NA',
      poaNumber: '',
      poaDate: '',
      resolutionNumber: '',
      resolutionDate: '',
      authorizationDetails: 'NA',
    },
    schedule3: {
      borrowers: [
        {
          id: 'br-1',
          fullName: '',
          age: 'Adult',
          residentialAddress: '',
          registeredOfficeAddress: '',
          principalPlaceOfBusiness: '',
          businessAddress: '',
          borrowerType: 'Individual',
        },
      ],
      facilityAgreements: [
        {
          id: 'fa-1',
          facilityId: 'fac-1',
          facilityName: 'POWER HOME BRE',
          sanctionRefNo: getSanctionRefByFacilityName('POWER HOME BRE'),
          groupDescription: '',
          agreementType: 'Facility Agreement',
          executionDate: '',
          executionPlace: bankDefaults.defaultPlace || 'SURAT',
          borrowerReferences: 'the Borrower and the Bank',
          details: [
            {
              id: 'fad-1',
              facilityName: 'POWER HOME BRE',
              agreementType: 'Facility Agreement',
              executionDate: '',
              executionPlace: bankDefaults.defaultPlace || 'SURAT',
              borrowerReferences: 'the Borrower and the Bank',
              agreementDescription: '',
            },
          ],
        },
      ],
      sanctionLetters: [
        {
          id: 'sl-1',
          facilityId: 'fac-1',
          sanctionDate: '',
          sanctionRefNo: getSanctionRefByFacilityName('POWER HOME BRE'),
          bankName: bankDefaults.bankName || 'Axis Bank',
          associatedFacility: 'POWER HOME BRE',
          groupDescription: '',
          additionalDetails: '',
          details: [
            {
              id: 'sld-1',
              sanctionDate: '',
              sanctionRefNo: getSanctionRefByFacilityName('POWER HOME BRE'),
              additionalDetails: '',
              customDescription: '',
            },
          ],
        },
      ],
      facilities: [
        {
          id: 'fac-1',
          facilityName: 'POWER HOME BRE',
          sanctionRefNo: getSanctionRefByFacilityName('POWER HOME BRE'),
          facilityAmount: '',
          associatedSanctionLetter: getSanctionRefByFacilityName('POWER HOME BRE'),
        },
      ],
      authorizationsApplicable: 'No',
      authorizationDescription: 'NA',
      section281Details: '',
      nocDetails: '',
      otherApprovals: '',
      rankingOfSecurityInterest: 'First',
      rankingDescription: '',
    },
    schedule4: {
      titleDocuments: [
        {
          id: 'td-1',
          serialNo: '1',
          documentType: 'Registered Sale Deed',
          copyType: 'Original',
          registrationNo: '',
          oldRegistrationNo: '',
          documentDate: '',
          oldDocumentDate: '',
          executedBy: '',
          executedInFavourOf: '',
          poaHolder: '',
          rrDetails: 'alongwith its RR',
          remarks: '',
          manualDescriptionOverride: false,
          customDescription: '',
        },
      ],
    },
    schedule5: {
      properties: [
        {
          id: 'prop-1',
          propertyType: 'residential house property',
          houseFlatUnitNo: '',
          plotNo: '',
          societyBuildingName: '',
          landArea: '',
          propertyArea: '',
          areaUnit: 'Sq. Yards',
          revenueSurveyNo: '',
          blockNo: '',
          surveyNo: '',
          villageMoje: '',
          talukaSubDistrict: '',
          district: 'Surat',
          state: 'Gujarat',
          boundaries: { east: '', west: '', north: '', south: '' },
          commonAreaRights: true,
          waterFacilities: true,
          drainage: true,
          easementRights: true,
          fixturesAndFittings: true,
          otherPropertyRights: '',
          manualDescriptionOverride: false,
          completePropertyDescription: '',
        },
      ],
    },
    schedule6: {
      hasExistingCharges: 'NIL',
      existingCharges: [],
    },
    conditionalClauses: {
      sec180_companies_act: 'NOT_APPLICABLE',
      sec281_income_tax: 'NOT_APPLICABLE',
      authorized_person_deposit: 'NOT_APPLICABLE',
      existing_charges_disclosure: 'NIL',
      clauseNotes: '',
    },
    execution: {
      executionDate: '',
      bankOfficerSignatureImage: '',
      bankOfficerPhotoImage: '',
    },
  };
}
