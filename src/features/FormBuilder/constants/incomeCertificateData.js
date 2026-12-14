import { normalizeToDigits, numberToGujaratiRupeesWords } from '../../../utils/gujaratiNumberToWords';

export const INCOME_CERTIFICATE_PURPOSE_OPTIONS = [
  { value: 'લોન માટે', label: 'લોન માટે (Loan)' },
  { value: 'શિષ્યવૃત્તિ', label: 'શિષ્યવૃત્તિ (Scholarship)' },
  { value: 'શૈક્ષણિક હેતુ માટે', label: 'શૈક્ષણિક હેતુ માટે (Education)' },
  { value: 'સરકારી યોજના સહાય', label: 'સરકારી યોજના સહાય (Govt Scheme Assistance)' },
  { value: 'અન્ય ઉપયોગ', label: 'અન્ય ઉપયોગ (Other)' },
];

export const INCOME_CERTIFICATE_OCCUPATION_OPTIONS = [
  { value: 'નોકરી', label: 'નોકરી (Job)' },
  { value: 'ધંધો', label: 'ધંધો (Business)' },
  { value: 'વ્યવસાય', label: 'વ્યવસાય (Profession)' },
  { value: 'ખેતી', label: 'ખેતી (Agriculture)' },
  { value: 'મજૂરી', label: 'મજૂરી (Majuri / Labour)' },
  { value: 'ઘરકામ', label: 'ઘરકામ (Housewife / Gharkam)' },
  { value: 'નિવૃત્ત', label: 'નિવૃત્ત (Retired / Nivrut)' },
  { value: 'વિદ્યાર્થી', label: 'વિદ્યાર્થી (Student)' },
  { value: 'અન્ય', label: 'અન્ય (Other)' },
];

export const FAMILY_INCOME_SOURCE_OPTIONS = [
  { value: 'નોકરી', label: 'નોકરી (Job)' },
  { value: 'ધંધો', label: 'ધંધો (Business)' },
  { value: 'વ્યવસાય', label: 'વ્યવસાય (Profession)' },
  { value: 'ખેતી', label: 'ખેતી (Agriculture)' },
  { value: 'પશુપાલન', label: 'પશુપાલન (Animal Husbandry)' },
  { value: 'મજૂરી', label: 'મજૂરી (Majuri / Labour)' },
  { value: 'સ્વ પાર્જત સંપત્તિ થકી', label: 'સ્વ પાર્જત સંપત્તિ થકી (Self-acquired Property)' },
  { value: 'વડીલો પાર્જત સંપત્તિ થકી', label: 'વડીલો પાર્જત સંપત્તિ થકી (Ancestral Property)' },
  { value: 'ઘરકામ', label: 'ઘરકામ (Housewife / Gharkam)' },
  { value: 'નિવૃત્ત', label: 'નિવૃત્ત (Retired / Nivrut)' },
  { value: 'વિદ્યાર્થી', label: 'વિદ્યાર્થી (Student)' },
  { value: 'અન્ય સ્ત્રોત', label: 'અન્ય સ્ત્રોત (Other)' },
];

export function createEmptyFamilyMember() {
  return {
    name: '',
    relationship: '',
    age: '',
    incomeSources: [],
    annualIncome: '',
  };
}

export function createEmptyAgriLandRecord() {
  return {
    district: '',
    taluka: '',
    village: '',
    accountNumber: '',
    surveyNumber: '',
  };
}

export function getPreviousFinancialYear(financialYear) {
  const match = String(financialYear || '').trim().match(/^(\d{4})\s*[-/]\s*(\d{2,4})$/);
  if (!match) return '';
  const startYear = parseInt(match[1], 10);
  if (Number.isNaN(startYear) || startYear < 1900) return '';
  const prevStart = startYear - 1;
  const prevEndShort = String(startYear % 100).padStart(2, '0');
  return `${prevStart}-${prevEndShort}`;
}

export function parseNumericAmount(value) {
  const normalized = normalizeToDigits(String(value ?? '')).replace(/[,/\-\s₹]/g, '');
  if (!normalized) return 0;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function computeFamilyIncomeSummary(familyMembers = [], applicantName = '') {
  const rows = Array.isArray(familyMembers) ? familyMembers : [];
  const activeRows = rows.filter((m) => {
    if (!m) return false;
    const hasSources = Array.isArray(m.incomeSources) ? m.incomeSources.length > 0 : Boolean(m.incomeSource);
    return Boolean(
      String(m.name || '').trim() ||
        String(m.relationship || '').trim() ||
        String(m.age || '').trim() ||
        hasSources ||
        String(m.annualIncome || '').trim()
    );
  });

  let totalIncome = 0;
  let earningMembers = 0;
  let applicantIncome = 0;
  let parentsIncome = 0;
  let otherMembersIncome = 0;

  const normalizedApplicant = String(applicantName || '').trim().toLowerCase();

  activeRows.forEach((m) => {
    const inc = parseNumericAmount(m.annualIncome);
    totalIncome += inc;
    if (inc > 0) earningMembers += 1;

    const rel = String(m.relationship || '').trim().toLowerCase();
    const name = String(m.name || '').trim().toLowerCase();

    const isSelf =
      rel === 'પોતે' ||
      rel === 'અરજદાર' ||
      rel === 'self' ||
      rel === 'applicant' ||
      (normalizedApplicant && name && name === normalizedApplicant);

    const isParent =
      rel === 'પિતા' ||
      rel === 'માતા' ||
      rel === 'father' ||
      rel === 'mother' ||
      rel.includes('પિતા') ||
      rel.includes('માતા');

    if (isSelf) {
      applicantIncome += inc;
    } else if (isParent) {
      parentsIncome += inc;
    } else {
      otherMembersIncome += inc;
    }
  });

  return {
    totalMembers: activeRows.length,
    earningMembers,
    totalIncome,
    applicantIncome,
    parentsIncome,
    otherMembersIncome,
  };
}

export function resolveIncomeCertificateSummary(data = {}) {
  const computed = computeFamilyIncomeSummary(data.familyMembers, data.applicant?.fullName);
  const overrides = data.summary?.overrides || {};
  const pick = (key) =>
    overrides[key] && data.summary?.[key] !== undefined && data.summary?.[key] !== ''
      ? data.summary[key]
      : String(computed[key]);

  const totalIncomeStr = pick('totalIncome');
  return {
    computed,
    totalMembers: pick('totalMembers'),
    earningMembers: pick('earningMembers'),
    totalIncome: totalIncomeStr,
    applicantIncome: pick('applicantIncome'),
    parentsIncome: pick('parentsIncome'),
    otherMembersIncome: pick('otherMembersIncome'),
    totalIncomeWords:
      data.declaration?.totalIncomeWords || numberToGujaratiRupeesWords(totalIncomeStr),
  };
}

export function createIncomeCertificateData() {
  return {
    application: {
      applicationNumber: '',
      applicationDate: '',
      areaType: 'urban', // 'urban' | 'rural'
      designatedOfficer: 'mamlatdar', // 'mamlatdar' | 'tdo'
      officeName: '',
      district: '',
      taluka: '',
      financialYear: '2026-27',
    },
    applicant: {
      fullName: '',
      guardianName: '',
      isOrphanOrDestitute: 'no', // 'yes' | 'no'
      guardianAadhaar: '',
      fullAddress: '',
      permanentAddress: '',
      currentAddress: '',
      currentAddressProofType: '',
      currentAddressProofNumber: '',
      currentDistrict: '',
      currentTaluka: '',
      currentVillageCity: '',
      mobile: '',
      email: '',
      age: '',
    },
    purpose: {
      type: '',
      otherDetails: '',
    },
    occupation: {
      type: '',
      details: '',
      jobPanNumber: '',
      employerName: '',
      designation: '',
      businessRegDetails: '',
      gstNumber: '',
      agriculturalLands: [createEmptyAgriLandRecord()],
    },
    familyMembers: Array.from({ length: 7 }, () => createEmptyFamilyMember()),
    summary: {
      totalMembers: '0',
      earningMembers: '0',
      totalIncome: '0',
      applicantIncome: '0',
      parentsIncome: '0',
      otherMembersIncome: '0',
      overrides: {},
    },
    electricity: {
      consumerNo: '',
      consumerName: '',
      consumerAddress: '',
      latestAmount: '',
    },
    declaration: {
      state: 'ગુજરાત',
      totalIncomeWords: '',
    },
  };
}

const isBlank = (v) => !String(v || '').trim();

export function validateIncomeCertificate(data = {}) {
  const errors = {};
  if (isBlank(data.applicant?.fullName)) {
    errors['applicant.fullName'] = 'Applicant full name is required';
  }
  if (isBlank(data.applicant?.guardianName)) {
    errors['applicant.guardianName'] = 'Father / Mother / Husband / Guardian name is required';
  }
  if (data.applicant?.isOrphanOrDestitute === 'yes') {
    const aadhaar = normalizeToDigits(data.applicant?.guardianAadhaar || '').replace(/\s+/g, '');
    if (!/^\d{12}$/.test(aadhaar)) {
      errors['applicant.guardianAadhaar'] = '12-digit Guardian Aadhaar number is required';
    }
  }
  const mobile = normalizeToDigits(data.applicant?.mobile || '').replace(/\s+/g, '');
  if (mobile && !/^\d{10}$/.test(mobile)) {
    errors['applicant.mobile'] = 'Enter a valid 10-digit mobile number';
  }
  const email = String(data.applicant?.email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors['applicant.email'] = 'Enter a valid email address';
  }
  if (data.occupation?.type === 'નોકરી' && data.occupation?.jobPanNumber) {
    const pan = String(data.occupation.jobPanNumber).trim().toUpperCase();
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) {
      errors['occupation.jobPanNumber'] = 'Enter a valid 10-character PAN (e.g. ABCDE1234F)';
    }
  }
  if (isBlank(data.application?.financialYear)) {
    errors['application.financialYear'] = 'Financial year is required';
  }
  return errors;
}
