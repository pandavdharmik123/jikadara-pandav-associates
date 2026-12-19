/**
 * Centralized Facility Name -> Sanction Reference Number mapping
 * and Schedule III normalization helpers for Mortgage Filing (MOE).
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
 * Normalize a single Facility Agreement record (supports both flat legacy rows
 * and grouped parent + child `details` rows).
 */
export function normalizeFacilityAgreementGroup(fa = {}, idx = 0, defaultPlace = 'SURAT') {
  const facilityName = (fa.facilityName || '').trim();
  const matched = getFacilityByName(facilityName);
  const sanctionRefNo = (fa.sanctionRefNo || matched?.sanctionRefNo || '').trim();

  const rawDetails = Array.isArray(fa.details) && fa.details.length > 0
    ? fa.details
    : [
        {
          id: fa.detailId || `${fa.id || `fa-${idx + 1}`}-d1`,
          facilityName: facilityName || '',
          agreementType: fa.agreementType || 'Facility Agreement',
          executionDate: fa.executionDate || '',
          executionPlace: fa.executionPlace || defaultPlace,
          borrowerReferences: fa.borrowerReferences || 'the Borrower and the Bank',
          agreementDescription: fa.agreementDescription || '',
        },
      ];

  const details = rawDetails.map((det, dIdx) => ({
    id: det.id || `${fa.id || `fa-${idx + 1}`}-d${dIdx + 1}`,
    facilityName: (det.facilityName ?? facilityName) || '',
    agreementType: det.agreementType || fa.agreementType || 'Facility Agreement',
    executionDate: det.executionDate ?? fa.executionDate ?? '',
    executionPlace: det.executionPlace ?? fa.executionPlace ?? defaultPlace,
    borrowerReferences: det.borrowerReferences ?? fa.borrowerReferences ?? 'the Borrower and the Bank',
    agreementDescription: det.agreementDescription ?? '',
  }));

  return {
    id: fa.id || `fa-${idx + 1}`,
    facilityId: fa.facilityId || `fac-${idx + 1}`,
    facilityName,
    sanctionRefNo,
    groupDescription: (fa.groupDescription || '').trim(),
    agreementType: fa.agreementType || 'Facility Agreement',
    executionDate: fa.executionDate || details[0]?.executionDate || '',
    executionPlace: fa.executionPlace || details[0]?.executionPlace || defaultPlace,
    borrowerReferences: fa.borrowerReferences || details[0]?.borrowerReferences || 'the Borrower and the Bank',
    details,
  };
}

/**
 * Normalize a single Sanction Letter record (supports both flat legacy rows
 * and grouped parent + child `details` rows).
 */
export function normalizeSanctionLetterGroup(sl = {}, idx = 0) {
  const associatedFacility = (sl.associatedFacility || sl.facilityName || '').trim();
  const matched = getFacilityByName(associatedFacility);
  const sanctionRefNo = (sl.sanctionRefNo || matched?.sanctionRefNo || '').trim();

  const rawDetails = Array.isArray(sl.details) && sl.details.length > 0
    ? sl.details
    : [
        {
          id: sl.detailId || `${sl.id || `sl-${idx + 1}`}-d1`,
          sanctionDate: sl.sanctionDate || '',
          sanctionRefNo,
          additionalDetails: sl.additionalDetails || '',
          customDescription: sl.customDescription || '',
        },
      ];

  const details = rawDetails.map((det, dIdx) => ({
    id: det.id || `${sl.id || `sl-${idx + 1}`}-d${dIdx + 1}`,
    sanctionDate: det.sanctionDate ?? sl.sanctionDate ?? '',
    sanctionRefNo: (det.sanctionRefNo ?? sanctionRefNo) || '',
    additionalDetails: det.additionalDetails ?? '',
    customDescription: det.customDescription ?? '',
  }));

  return {
    id: sl.id || `sl-${idx + 1}`,
    facilityId: sl.facilityId || `fac-${idx + 1}`,
    associatedFacility,
    sanctionRefNo,
    groupDescription: (sl.groupDescription || '').trim(),
    sanctionDate: sl.sanctionDate || details[0]?.sanctionDate || '',
    additionalDetails: sl.additionalDetails || '',
    details,
  };
}
