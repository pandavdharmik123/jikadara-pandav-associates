/**
 * Centralized Facility Name -> Sanction Reference Number mapping,
 * segmented sanction reference parsing/building, and Schedule III
 * single-section synchronization helpers for Mortgage Filing.
 */

export const MOE_FACILITY_OPTIONS = [
  {
    id: 'power-home-bre',
    facilityName: 'POWER HOME BRE',
    sanctionCode: 'PH_PSL_FLOATING_BRE',
    sanctionNumberPrefix: '',
    sanctionNumber: '31589475',
    sanctionBranch: 'RAC-ADAJAN ASC',
    yearSeparator: '/ ',
    sanctionYear: '26-27',
    sanctionRefNo: 'PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27',
  },
  {
    id: 'insurance-loan',
    facilityName: 'INSURANCE LOAN',
    sanctionCode: 'IN_LNPINS_FLOATING_BRE',
    sanctionNumberPrefix: 'FINNONE_',
    sanctionNumber: '31957425',
    sanctionBranch: 'ADAJAN ASC-',
    yearSeparator: '/',
    sanctionYear: '26-27',
    sanctionRefNo: 'IN_LNPINS_FLOATING_BRE/FINNONE_31957425/ADAJAN ASC-/26-27',
  },
  {
    id: 'power-home-vanilla-bre',
    facilityName: 'POWER HOME VANILLA BRE',
    sanctionCode: 'PH_LNPHG_FLOATING_BRE',
    sanctionNumberPrefix: '',
    sanctionNumber: '16999900',
    sanctionBranch: 'RAC-SURAT RAC',
    yearSeparator: '/ ',
    sanctionYear: '26-27',
    sanctionRefNo: 'PH_LNPHG_FLOATING_BRE/16999900/RAC-SURAT RAC/ 26-27',
  },
  {
    id: 'asset-power-asha-bre',
    facilityName: 'ASSET POWER ASHA BRE',
    sanctionCode: 'PC_LNPCP_ASHA_BRE',
    sanctionNumberPrefix: '',
    sanctionNumber: '31892988',
    sanctionBranch: 'RAC-ADAJAN ASC',
    yearSeparator: '/ ',
    sanctionYear: '26-27',
    sanctionRefNo: 'PC_LNPCP_ASHA_BRE/31892988/RAC-ADAJAN ASC/ 26-27',
  },
  {
    id: 'asset-power-bre',
    facilityName: 'ASSET POWER BRE',
    sanctionCode: 'LP_LNLAP_BRE',
    sanctionNumberPrefix: '',
    sanctionNumber: '32083889',
    sanctionBranch: 'RAC-ADAJAN ASC',
    yearSeparator: '/ ',
    sanctionYear: '26-27',
    sanctionRefNo: 'LP_LNLAP_BRE/32083889/RAC-ADAJAN ASC/ 26-27',
  },
  {
    id: 'power-home-staf-bre',
    facilityName: 'POWER HOME STAF BRE',
    sanctionCode: 'PH_FIXED_STAF_BRE',
    sanctionNumberPrefix: '',
    sanctionNumber: '31484577',
    sanctionBranch: 'ADAJAN ASC-',
    yearSeparator: '/',
    sanctionYear: '26-27',
    sanctionRefNo: 'PH_FIXED_STAF_BRE/31484577/ADAJAN ASC-/26-27',
  },
];

const BY_NAME_MAP = new Map(
  MOE_FACILITY_OPTIONS.map((item) => [item.facilityName.trim().toUpperCase(), item])
);

const BY_REF_MAP = new Map(
  MOE_FACILITY_OPTIONS.map((item) => [item.sanctionRefNo.trim().toUpperCase(), item])
);

export function createStableId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getFacilityByName(name) {
  if (!name) return null;
  return BY_NAME_MAP.get(String(name).trim().toUpperCase()) || null;
}

export function getFacilityBySanctionRef(ref) {
  if (!ref) return null;
  return BY_REF_MAP.get(String(ref).trim().toUpperCase()) || null;
}

export function getSanctionRefByFacilityName(name) {
  return getFacilityByName(name)?.sanctionRefNo || '';
}

export function buildSanctionRefNo(parts = {}) {
  const code = String(parts.sanctionCode || '').trim();
  const numPrefix = String(parts.sanctionNumberPrefix || '');
  const num = String(parts.sanctionNumber || '').trim();
  const branch = String(parts.sanctionBranch || '').trim();
  const year = String(parts.sanctionYear || '').trim();
  const sep = parts.yearSeparator ?? '/ ';

  if (!code && !num && !branch && !year) return '';
  const middle = `${numPrefix}${num}`;
  const base = [code, middle, branch].join('/');
  return year ? `${base}${sep}${year}` : base;
}

/**
 * Parse a sanction reference string into its editable '/' separated parts,
 * using the facility preset defaults for any missing pieces.
 */
export function parseSanctionRefParts(rawRef = '', facilityName = '') {
  const preset = getFacilityByName(facilityName);
  const ref = String(rawRef || '').trim();

  if (!ref && preset) {
    return {
      sanctionCode: preset.sanctionCode,
      sanctionNumberPrefix: preset.sanctionNumberPrefix,
      sanctionNumber: preset.sanctionNumber,
      sanctionBranch: preset.sanctionBranch,
      yearSeparator: preset.yearSeparator,
      sanctionYear: preset.sanctionYear,
      sanctionRefNo: preset.sanctionRefNo,
    };
  }

  const segments = ref.split('/');
  if (segments.length >= 4) {
    const sanctionCode = segments[0].trim();
    const rawMiddle = segments[1].trim();
    const presetPrefix = preset?.sanctionNumberPrefix || '';
    const hasPresetPrefix = presetPrefix && rawMiddle.toUpperCase().startsWith(presetPrefix.toUpperCase());
    const sanctionNumberPrefix = hasPresetPrefix ? rawMiddle.slice(0, presetPrefix.length) : '';
    const sanctionNumber = hasPresetPrefix ? rawMiddle.slice(presetPrefix.length) : rawMiddle;
    const sanctionBranch = segments[2].trim();
    const rawYearSegment = segments.slice(3).join('/');
    const yearSeparator = rawYearSegment.startsWith(' ') ? '/ ' : '/';
    const sanctionYear = rawYearSegment.trim();

    const assembled = buildSanctionRefNo({
      sanctionCode,
      sanctionNumberPrefix,
      sanctionNumber,
      sanctionBranch,
      yearSeparator,
      sanctionYear,
    });

    return {
      sanctionCode,
      sanctionNumberPrefix,
      sanctionNumber,
      sanctionBranch,
      yearSeparator,
      sanctionYear,
      sanctionRefNo: assembled,
    };
  }

  return {
    sanctionCode: preset?.sanctionCode || ref,
    sanctionNumberPrefix: preset?.sanctionNumberPrefix || '',
    sanctionNumber: preset?.sanctionNumber || '',
    sanctionBranch: preset?.sanctionBranch || '',
    yearSeparator: preset?.yearSeparator ?? '/ ',
    sanctionYear: preset?.sanctionYear || '26-27',
    sanctionRefNo: ref || preset?.sanctionRefNo || '',
  };
}

export function buildFacilitySelectOptions(currentFacilityName = '') {
  const base = MOE_FACILITY_OPTIONS.map((opt) => ({
    value: opt.sanctionRefNo,
    label: opt.facilityName,
    facilityName: opt.facilityName,
    sanctionRefNo: opt.sanctionRefNo,
  }));

  const trimmed = String(currentFacilityName || '').trim();
  if (trimmed && !getFacilityByName(trimmed)) {
    base.push({
      value: `CUSTOM:${trimmed}`,
      label: trimmed,
      facilityName: trimmed,
      sanctionRefNo: '',
    });
  }
  return base;
}

export function getDropdownValueForFacility(facilityName = '', sanctionRefNo = '') {
  const matched = getFacilityByName(facilityName) || getFacilityBySanctionRef(sanctionRefNo);
  if (matched) return matched.sanctionRefNo;
  const trimmed = String(facilityName || '').trim();
  return trimmed ? `CUSTOM:${trimmed}` : undefined;
}

/**
 * Create a new unified Facility entry (used as the single source of truth
 * in the merged Schedule III input section).
 */
export function createUnifiedFacilityItem(facilityName = '', defaultPlace = 'SURAT') {
  const matched = getFacilityByName(facilityName);
  const resolvedName = matched ? matched.facilityName : String(facilityName || '').trim();
  const parts = parseSanctionRefParts('', resolvedName);

  return {
    id: createStableId('fac'),
    facilityName: resolvedName,
    executionDate: '',
    executionPlace: defaultPlace,
    sanctionDate: '',
    sanctionCode: parts.sanctionCode,
    sanctionNumberPrefix: parts.sanctionNumberPrefix,
    sanctionNumber: parts.sanctionNumber,
    sanctionBranch: parts.sanctionBranch,
    yearSeparator: parts.yearSeparator,
    sanctionYear: parts.sanctionYear || '26-27',
    sanctionRefNo: parts.sanctionRefNo,
    facilityAmount: '',
    associatedSanctionLetter: parts.sanctionRefNo,
    agreementDescription: '',
    additionalDetails: '',
  };
}

/**
 * Derive `facilityAgreements` and `sanctionLetters` directly from the unified
 * `facilities` list so preview, validation, and DOCX generation stay 100% synced.
 */
export function syncSchedule3FromFacilities(s3 = {}, facilitiesList = [], defaultPlace = 'SURAT') {
  const facilities = facilitiesList.map((fac) => {
    const assembledRef = buildSanctionRefNo(fac) || fac.sanctionRefNo || '';
    return {
      ...fac,
      sanctionRefNo: assembledRef,
      associatedSanctionLetter: assembledRef,
    };
  });

  const facilityAgreements = facilities.map((fac, idx) => ({
    id: fac.agreementId || `fa-${fac.id || idx + 1}`,
    facilityId: fac.id,
    facilityName: fac.facilityName,
    sanctionRefNo: fac.sanctionRefNo,
    agreementType: 'Facility Agreement',
    executionDate: fac.executionDate || '',
    executionPlace: fac.executionPlace || defaultPlace,
    borrowerReferences: 'the Borrower and the Bank',
    agreementDescription: fac.agreementDescription || '',
    details: [
      {
        id: fac.agreementDetailId || `fad-${fac.id || idx + 1}`,
        facilityName: fac.facilityName,
        agreementType: 'Facility Agreement',
        executionDate: fac.executionDate || '',
        executionPlace: fac.executionPlace || defaultPlace,
        borrowerReferences: 'the Borrower and the Bank',
        agreementDescription: fac.agreementDescription || '',
      },
    ],
  }));

  const sanctionLetters = facilities.map((fac, idx) => ({
    id: fac.sanctionLetterId || `sl-${fac.id || idx + 1}`,
    facilityId: fac.id,
    associatedFacility: fac.facilityName,
    sanctionDate: fac.sanctionDate || '',
    sanctionRefNo: fac.sanctionRefNo,
    additionalDetails: fac.additionalDetails || '',
    details: [
      {
        id: fac.sanctionDetailId || `sld-${fac.id || idx + 1}`,
        sanctionDate: fac.sanctionDate || '',
        sanctionRefNo: fac.sanctionRefNo,
        additionalDetails: fac.additionalDetails || '',
      },
    ],
  }));

  return {
    ...s3,
    facilities,
    facilityAgreements,
    sanctionLetters,
  };
}

/**
 * Normalize legacy or partial `schedule3` data into the unified facility model
 * and derive synced `facilityAgreements` + `sanctionLetters`.
 */
export function normalizeSchedule3Data(s3 = {}, defaultPlace = 'SURAT') {
  const rawFacilities = Array.isArray(s3.facilities) ? s3.facilities : [];
  const rawAgreements = Array.isArray(s3.facilityAgreements) ? s3.facilityAgreements : [];
  const rawLetters = Array.isArray(s3.sanctionLetters) ? s3.sanctionLetters : [];

  const maxCount = Math.max(rawFacilities.length, rawAgreements.length, rawLetters.length, 1);
  const unifiedFacilities = [];

  for (let i = 0; i < maxCount; i += 1) {
    const rawFac = rawFacilities[i] || {};
    const rawFa = rawAgreements[i] || {};
    const rawSl = rawLetters[i] || {};
    const firstFaDet = (Array.isArray(rawFa.details) && rawFa.details[0]) || rawFa;
    const firstSlDet = (Array.isArray(rawSl.details) && rawSl.details[0]) || rawSl;

    const facilityId =
      rawFac.id ||
      rawFa.facilityId ||
      rawSl.facilityId ||
      createStableId('fac');

    const inferredName = (
      rawFac.facilityName ||
      rawFa.facilityName ||
      firstFaDet.facilityName ||
      rawSl.associatedFacility ||
      ''
    ).trim();

    const matched = getFacilityByName(inferredName);
    const facilityName = matched ? matched.facilityName : inferredName;

    const rawRef = (
      rawFac.sanctionRefNo ||
      firstSlDet.sanctionRefNo ||
      rawSl.sanctionRefNo ||
      rawFa.sanctionRefNo ||
      ''
    ).trim();

    const parsedParts = rawFac.sanctionCode !== undefined
      ? {
          sanctionCode: rawFac.sanctionCode,
          sanctionNumberPrefix: rawFac.sanctionNumberPrefix || '',
          sanctionNumber: rawFac.sanctionNumber || '',
          sanctionBranch: rawFac.sanctionBranch || '',
          yearSeparator: rawFac.yearSeparator ?? (matched?.yearSeparator ?? '/ '),
          sanctionYear: rawFac.sanctionYear || '26-27',
          sanctionRefNo: buildSanctionRefNo(rawFac) || rawRef,
        }
      : parseSanctionRefParts(rawRef, facilityName);

    unifiedFacilities.push({
      id: facilityId,
      agreementId: rawFa.id || `fa-${facilityId}`,
      sanctionLetterId: rawSl.id || `sl-${facilityId}`,
      facilityName,
      executionDate: rawFac.executionDate ?? firstFaDet.executionDate ?? rawFa.executionDate ?? '',
      executionPlace: rawFac.executionPlace ?? firstFaDet.executionPlace ?? rawFa.executionPlace ?? defaultPlace,
      sanctionDate: rawFac.sanctionDate ?? firstSlDet.sanctionDate ?? rawSl.sanctionDate ?? '',
      sanctionCode: parsedParts.sanctionCode,
      sanctionNumberPrefix: parsedParts.sanctionNumberPrefix,
      sanctionNumber: parsedParts.sanctionNumber,
      sanctionBranch: parsedParts.sanctionBranch,
      yearSeparator: parsedParts.yearSeparator,
      sanctionYear: parsedParts.sanctionYear || '26-27',
      sanctionRefNo: parsedParts.sanctionRefNo,
      facilityAmount: rawFac.facilityAmount ?? '',
      associatedSanctionLetter: parsedParts.sanctionRefNo,
      agreementDescription: rawFac.agreementDescription ?? firstFaDet.agreementDescription ?? rawFa.agreementDescription ?? '',
      additionalDetails: rawFac.additionalDetails ?? firstSlDet.additionalDetails ?? rawSl.additionalDetails ?? '',
    });
  }

  return syncSchedule3FromFacilities(s3, unifiedFacilities, defaultPlace);
}
