/**
 * Centralized Facility Name -> Sanction Reference Number mapping,
 * schedule synchronization, and normalization helpers for Mortgage Filing.
 */

export const MOE_FACILITY_OPTIONS = [
  {
    id: 'power-home-bre',
    facilityName: 'POWER HOME BRE',
    sanctionRefNo: 'PH_PSL_FLOATING_BRE/31589475/RAC-ADAJAN ASC/ 26-27',
  },
  {
    id: 'insurance-loan',
    facilityName: 'INSURANCE LOAN',
    sanctionRefNo: 'IN_LNPINS_FLOATING_BRE/FINNONE_31957425/ADAJAN ASC-/26-27',
  },
  {
    id: 'power-home-vanilla-bre',
    facilityName: 'POWER HOME VANILLA BRE',
    sanctionRefNo: 'PH_LNPHG_FLOATING_BRE/16999900/RAC-SURAT RAC/ 26-27',
  },
  {
    id: 'asset-power-asha-bre',
    facilityName: 'ASSET POWER ASHA BRE',
    sanctionRefNo: 'PC_LNPCP_ASHA_BRE/31892988/RAC-ADAJAN ASC/ 26-27',
  },
  {
    id: 'asset-power-bre',
    facilityName: 'ASSET POWER BRE',
    sanctionRefNo: 'LP_LNLAP_BRE/32083889/RAC-ADAJAN ASC/ 26-27',
  },
  {
    id: 'power-home-staf-bre',
    facilityName: 'POWER HOME STAF BRE',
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

export function createFacilityAgreementDetail(facilityName = '', defaultPlace = 'SURAT', overrides = {}) {
  return {
    id: overrides.id || createStableId('fad'),
    facilityName,
    agreementType: overrides.agreementType || 'Facility Agreement',
    executionDate: overrides.executionDate || '',
    executionPlace: overrides.executionPlace || defaultPlace,
    borrowerReferences: overrides.borrowerReferences || 'the Borrower and the Bank',
    agreementDescription: overrides.agreementDescription || '',
  };
}

export function createSanctionLetterDetail(sanctionRefNo = '', overrides = {}) {
  return {
    id: overrides.id || createStableId('sld'),
    sanctionDate: overrides.sanctionDate || '',
    sanctionRefNo,
    additionalDetails: overrides.additionalDetails || '',
    customDescription: overrides.customDescription || '',
  };
}

/**
 * Create a synchronized trio of records (Financial Facility + Facility Agreement + Sanction Letter)
 * linked by one stable `facilityId`.
 */
export function createSynchronizedFacilityBundle(facilityName = '', defaultPlace = 'SURAT') {
  const matched = getFacilityByName(facilityName);
  const resolvedName = matched ? matched.facilityName : String(facilityName || '').trim();
  const resolvedRef = matched ? matched.sanctionRefNo : '';
  const facilityId = createStableId('fac');

  return {
    facility: {
      id: facilityId,
      facilityName: resolvedName,
      sanctionRefNo: resolvedRef,
      facilityAmount: '',
      associatedSanctionLetter: resolvedRef,
    },
    agreement: {
      id: createStableId('fa'),
      facilityId,
      facilityName: resolvedName,
      sanctionRefNo: resolvedRef,
      groupDescription: '',
      agreementType: 'Facility Agreement',
      executionDate: '',
      executionPlace: defaultPlace,
      borrowerReferences: 'the Borrower and the Bank',
      details: [createFacilityAgreementDetail(resolvedName, defaultPlace)],
    },
    sanctionLetter: {
      id: createStableId('sl'),
      facilityId,
      associatedFacility: resolvedName,
      sanctionRefNo: resolvedRef,
      groupDescription: '',
      sanctionDate: '',
      additionalDetails: '',
      details: [createSanctionLetterDetail(resolvedRef)],
    },
  };
}

/**
 * Normalize legacy or partial `schedule3` data so:
 * - Every facility, agreement, agreement detail, sanction letter, and sanction detail has a stable ID.
 * - Parent-child `details` arrays always exist.
 * - Facilities, Facility Agreements, and Sanction Letters stay linked by `facilityId` and equal in count.
 * - Predefined facility names automatically fill missing `sanctionRefNo`.
 */
export function normalizeSchedule3Data(s3 = {}, defaultPlace = 'SURAT') {
  const rawFacilities = Array.isArray(s3.facilities) ? s3.facilities : [];
  const rawAgreements = Array.isArray(s3.facilityAgreements) ? s3.facilityAgreements : [];
  const rawLetters = Array.isArray(s3.sanctionLetters) ? s3.sanctionLetters : [];

  const maxCount = Math.max(rawFacilities.length, rawAgreements.length, rawLetters.length, 1);

  const facilities = [];
  const facilityAgreements = [];
  const sanctionLetters = [];

  for (let i = 0; i < maxCount; i += 1) {
    const rawFac = rawFacilities[i] || {};
    const rawFa = rawAgreements[i] || {};
    const rawSl = rawLetters[i] || {};

    const facilityId =
      rawFac.id ||
      rawFa.facilityId ||
      rawSl.facilityId ||
      createStableId('fac');

    const inferredName = (
      rawFac.facilityName ||
      rawFa.facilityName ||
      rawSl.associatedFacility ||
      ''
    ).trim();

    const matched = getFacilityByName(inferredName);
    const facilityName = matched ? matched.facilityName : inferredName;
    const sanctionRefNo =
      (matched?.sanctionRefNo) ||
      (rawFac.sanctionRefNo || '').trim() ||
      (rawSl.sanctionRefNo || '').trim();

    facilities.push({
      id: facilityId,
      facilityName,
      sanctionRefNo,
      facilityAmount: rawFac.facilityAmount ?? '',
      associatedSanctionLetter: rawFac.associatedSanctionLetter || sanctionRefNo,
    });

    const rawFaDetails =
      Array.isArray(rawFa.details) && rawFa.details.length > 0
        ? rawFa.details
        : [
            {
              id: createStableId('fad'),
              facilityName: rawFa.facilityName || facilityName,
              agreementType: rawFa.agreementType || 'Facility Agreement',
              executionDate: rawFa.executionDate || '',
              executionPlace: rawFa.executionPlace || defaultPlace,
              borrowerReferences: rawFa.borrowerReferences || 'the Borrower and the Bank',
              agreementDescription: rawFa.agreementDescription || '',
            },
          ];

    facilityAgreements.push({
      id: rawFa.id || createStableId('fa'),
      facilityId,
      facilityName: rawFa.facilityName || facilityName,
      sanctionRefNo: rawFa.sanctionRefNo || sanctionRefNo,
      groupDescription: rawFa.groupDescription || '',
      agreementType: rawFa.agreementType || 'Facility Agreement',
      executionDate: rawFa.executionDate || rawFaDetails[0]?.executionDate || '',
      executionPlace: rawFa.executionPlace || rawFaDetails[0]?.executionPlace || defaultPlace,
      borrowerReferences: rawFa.borrowerReferences || rawFaDetails[0]?.borrowerReferences || 'the Borrower and the Bank',
      details: rawFaDetails.map((d) =>
        createFacilityAgreementDetail(d.facilityName || facilityName, defaultPlace, d)
      ),
    });

    const rawSlDetails =
      Array.isArray(rawSl.details) && rawSl.details.length > 0
        ? rawSl.details
        : [
            {
              id: createStableId('sld'),
              sanctionDate: rawSl.sanctionDate || '',
              sanctionRefNo: rawSl.sanctionRefNo || sanctionRefNo,
              additionalDetails: rawSl.additionalDetails || '',
              customDescription: rawSl.customDescription || '',
            },
          ];

    sanctionLetters.push({
      id: rawSl.id || createStableId('sl'),
      facilityId,
      associatedFacility: rawSl.associatedFacility || facilityName,
      sanctionRefNo: rawSl.sanctionRefNo || sanctionRefNo,
      groupDescription: rawSl.groupDescription || '',
      sanctionDate: rawSl.sanctionDate || rawSlDetails[0]?.sanctionDate || '',
      additionalDetails: rawSl.additionalDetails || '',
      details: rawSlDetails.map((d) =>
        createSanctionLetterDetail(d.sanctionRefNo || sanctionRefNo, d)
      ),
    });
  }

  return {
    ...s3,
    facilities,
    facilityAgreements,
    sanctionLetters,
  };
}
