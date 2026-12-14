import { INCOME_CERTIFICATE_LAYOUT } from '../constants/incomeCertificateLayout';
import {
  getPreviousFinancialYear,
  resolveIncomeCertificateSummary,
} from '../constants/incomeCertificateData';
import { fitGhanshyamBlock, fitGhanshyamText, measureGhanshyamText } from '../constants/propertyTaxFont';
import { convertUnicodeToGhanshyamLegacy } from '../../../utils/ghanshyamLegacy';
import { formatIndianCurrency } from '../../../utils/gujaratiNumberToWords';

const GHANSHYAM_FONT = "'Ghanshyam', sans-serif";
const LATIN_RE = /[A-Za-z]/;
const DEFAULT_MAX_FONT_SIZE = 13;

function fitAsciiText(text, maxWidth, maxSize = DEFAULT_MAX_FONT_SIZE, minSize = 6.5) {
  const len = String(text || '').length || 1;
  const approxPerChar = 0.54;
  const ideal = maxWidth / (len * approxPerChar);
  return Math.max(minSize, Math.min(maxSize, Math.round(ideal * 10) / 10));
}

function prepareText(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return null;
  if (!LATIN_RE.test(raw)) {
    return {
      text: convertUnicodeToGhanshyamLegacy(raw),
      isGujarati: true,
    };
  }
  return { text: raw, isGujarati: false };
}

function resolveBox(baseBox, fieldId, overrides = {}) {
  const patch = overrides?.[fieldId];
  if (!patch || typeof patch !== 'object') return baseBox;
  return { ...baseBox, ...patch };
}

function pushText(ops, page, baseBox, rawValue, fieldId, overrides, options = {}) {
  const box = resolveBox(baseBox, fieldId, overrides);
  const prepared = prepareText(rawValue);
  if (!prepared || !box || box.w <= 0) return;
  const maxSize = box.size ?? options.maxSize ?? DEFAULT_MAX_FONT_SIZE;
  const minSize = options.minSize ?? 6.5;
  const size = prepared.isGujarati
    ? fitGhanshyamText(prepared.text, box.w - 4, maxSize, minSize)
    : fitAsciiText(prepared.text, box.w - 4, maxSize, minSize);

  ops.push({
    type: 'text',
    page,
    text: prepared.text,
    x: box.x,
    y: box.top,
    w: box.w,
    h: box.h,
    size,
    align: box.align || options.align || 'left',
    fieldId,
    ...(prepared.isGujarati ? { fontFamily: GHANSHYAM_FONT } : {}),
  });
}

function pushBlock(ops, page, baseBox, rawValue, fieldId, overrides, options = {}) {
  const box = resolveBox(baseBox, fieldId, overrides);
  const prepared = prepareText(rawValue);
  if (!prepared || !box || box.w <= 0) return;
  const maxSize = box.size ?? options.maxSize ?? DEFAULT_MAX_FONT_SIZE;
  const minSize = options.minSize ?? 6.5;

  if (prepared.isGujarati) {
    const { lines, size, lineHeight } = fitGhanshyamBlock(prepared.text, box.w, box.h, {
      maxSize,
      minSize,
      lineHeightFactor: 1.15,
      paddingX: 4,
      paddingY: 2,
    });
    ops.push({
      type: 'block',
      page,
      lines,
      x: box.x,
      y: box.top,
      w: box.w,
      h: box.h,
      size,
      lineHeight,
      align: box.align || options.align || 'left',
      fieldId,
      fontFamily: GHANSHYAM_FONT,
    });
    return;
  }

  const size = Math.min(maxSize, 10.5);
  const maxChars = Math.max(12, Math.floor((box.w - 6) / (size * 0.54)));
  const words = prepared.text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  ops.push({
    type: 'block',
    page,
    lines,
    x: box.x,
    y: box.top,
    w: box.w,
    h: box.h,
    size: lines.length > 2 ? Math.max(minSize, size - 1.5) : size,
    lineHeight: Math.round(size * 1.15 * 10) / 10,
    align: box.align || options.align || 'left',
    fieldId,
  });
}

function pushTwoLineText(ops, page, baseBox1, baseBox2, rawValue, fieldId, overrides) {
  const box1 = resolveBox(baseBox1, fieldId, overrides);
  const box2 = resolveBox(baseBox2, `${fieldId}Line2`, overrides);
  const prepared = prepareText(rawValue);
  if (!prepared || !box1 || box1.w <= 0) return;

  const targetSize = box1.size ?? DEFAULT_MAX_FONT_SIZE;
  const measure = (txt) =>
    prepared.isGujarati
      ? measureGhanshyamText(txt, targetSize)
      : txt.length * targetSize * 0.54;

  const words = prepared.text.split(/\s+/);
  let line1 = '';
  let splitIdx = words.length;
  for (let i = 0; i < words.length; i += 1) {
    const candidate = line1 ? `${line1} ${words[i]}` : words[i];
    if (measure(candidate) <= box1.w - 6 || !line1) {
      line1 = candidate;
    } else {
      splitIdx = i;
      break;
    }
  }
  const line2 = words.slice(splitIdx).join(' ');

  ops.push({
    type: 'text',
    page,
    text: line1,
    x: box1.x,
    y: box1.top,
    w: box1.w,
    h: box1.h,
    size: line2 ? targetSize : (prepared.isGujarati
      ? fitGhanshyamText(line1, box1.w - 4, targetSize, 6.5)
      : fitAsciiText(line1, box1.w - 4, targetSize, 6.5)),
    align: box1.align || 'left',
    fieldId,
    ...(prepared.isGujarati ? { fontFamily: GHANSHYAM_FONT } : {}),
  });

  if (line2 && box2 && box2.w > 0) {
    const size2 = prepared.isGujarati
      ? fitGhanshyamText(line2, box2.w - 4, targetSize, 6.5)
      : fitAsciiText(line2, box2.w - 4, targetSize, 6.5);
    ops.push({
      type: 'text',
      page,
      text: line2,
      x: box2.x,
      y: box2.top,
      w: box2.w,
      h: box2.h,
      size: size2,
      align: box2.align || 'left',
      fieldId: `${fieldId}Line2`,
      ...(prepared.isGujarati ? { fontFamily: GHANSHYAM_FONT } : {}),
    });
  }
}

function joinNonEmpty(parts, sep = ', ') {
  return parts.map((p) => String(p || '').trim()).filter(Boolean).join(sep);
}

export function buildIncomeCertificateOverlays(data = {}, coordOverrides = null) {
  const ops = [];
  const L = INCOME_CERTIFICATE_LAYOUT;
  const overrides = coordOverrides || data.__coordOverrides || {};

  const app = data.application || {};
  const applicant = data.applicant || {};
  const purpose = data.purpose || {};
  const occ = data.occupation || {};
  const elec = data.electricity || {};
  const summary = resolveIncomeCertificateSummary(data);

  // ── Page 1: Appendix 1 (Application Details & Applicant Info) ────────
  pushText(ops, 1, L.page1.applicationNumber, app.applicationNumber, 'page1.applicationNumber', overrides);
  pushText(ops, 1, L.page1.applicationDate, app.applicationDate, 'page1.applicationDate', overrides);

  const officeText = joinNonEmpty([app.officeName, app.taluka, app.district]);
  if (app.areaType === 'rural' || app.designatedOfficer === 'tdo') {
    pushText(ops, 1, L.page1.ruralTdo, officeText, 'page1.ruralTdo', overrides);
  } else {
    pushText(ops, 1, L.page1.urbanMamlatdar, officeText, 'page1.urbanMamlatdar', overrides);
  }

  pushText(ops, 1, L.page1.applicantName, applicant.fullName, 'page1.applicantName', overrides);
  pushText(ops, 1, L.page1.guardianName, applicant.guardianName, 'page1.guardianName', overrides);
  if (applicant.isOrphanOrDestitute === 'yes') {
    pushText(ops, 1, L.page1.guardianAadhaar, applicant.guardianAadhaar, 'page1.guardianAadhaar', overrides);
  }

  pushText(ops, 1, L.page1.fullAddress, applicant.fullAddress, 'page1.fullAddress', overrides);
  pushTwoLineText(
    ops,
    1,
    L.page1.permanentAddress,
    L.page1.permanentAddressLine2,
    applicant.permanentAddress,
    'page1.permanentAddress',
    overrides
  );

  const currentProofSummary = joinNonEmpty([
    applicant.currentAddress,
    joinNonEmpty([applicant.currentAddressProofType, applicant.currentAddressProofNumber], ' - '),
    joinNonEmpty([applicant.currentVillageCity, applicant.currentTaluka, applicant.currentDistrict]),
  ]);
  pushTwoLineText(
    ops,
    1,
    L.page1.currentAddress,
    L.page1.currentAddressLine2,
    currentProofSummary,
    'page1.currentAddress',
    overrides
  );

  pushText(ops, 1, L.page1.mobile, applicant.mobile, 'page1.mobile', overrides);
  pushText(ops, 1, L.page1.email, applicant.email, 'page1.email', overrides);

  const purposeText =
    purpose.type === 'અન્ય ઉપયોગ' && purpose.otherDetails
      ? `${purpose.type} (${purpose.otherDetails})`
      : purpose.type;
  pushText(ops, 1, L.page1.purpose, purposeText, 'page1.purpose', overrides);

  const occParts = [occ.type, occ.details];
  if (occ.type === 'નોકરી') {
    occParts.push(joinNonEmpty([occ.employerName, occ.designation]));
  } else if (occ.type === 'ધંધો' || occ.type === 'વ્યવસાય') {
    occParts.push(joinNonEmpty([occ.businessRegDetails, occ.gstNumber ? `GST: ${occ.gstNumber}` : '']));
  }
  pushText(ops, 1, L.page1.occupation, joinNonEmpty(occParts), 'page1.occupation', overrides);

  if (occ.type === 'ખેતી' && Array.isArray(occ.agriculturalLands)) {
    const landText = occ.agriculturalLands
      .map((r) =>
        joinNonEmpty([r.district, r.taluka, r.village, r.accountNumber ? `ખાતા: ${r.accountNumber}` : '', r.surveyNumber ? `સર્વે: ${r.surveyNumber}` : ''])
      )
      .filter(Boolean)
      .join(' | ');
    pushBlock(ops, 1, L.page1.agriLandDetails, landText, 'page1.agriLandDetails', overrides);
  }

  if (occ.type === 'નોકરી' && occ.jobPanNumber) {
    pushText(ops, 1, L.page1.jobPanNumber, occ.jobPanNumber, 'page1.jobPanNumber', overrides);
  }

  // ── Page 2: Appendix 1 (Family Table, Summary & Electricity) ─────────
  const fTable = L.page2.familyTable;
  const members = Array.isArray(data.familyMembers) ? data.familyMembers : [];
  for (let i = 0; i < Math.min(fTable.maxRows, members.length); i += 1) {
    const m = members[i];
    if (!m) continue;
    const sourcesText =
      m.incomeSource || (Array.isArray(m.incomeSources) ? m.incomeSources.join(', ') : '');
    const hasAny = m.name || m.relationship || m.age || sourcesText || m.annualIncome;
    if (!hasAny) continue;

    const top = fTable.startTop + i * fTable.rowStep;
    pushText(ops, 2, { x: fTable.name.x, top, w: fTable.name.w, h: fTable.h }, m.name, `page2.family.${i}.name`, overrides);
    pushText(ops, 2, { x: fTable.relationship.x, top, w: fTable.relationship.w, h: fTable.h }, m.relationship, `page2.family.${i}.relationship`, overrides, { align: 'center' });
    pushText(ops, 2, { x: fTable.age.x, top, w: fTable.age.w, h: fTable.h }, m.age, `page2.family.${i}.age`, overrides, { align: 'center' });
    pushText(ops, 2, { x: fTable.incomeSource.x, top, w: fTable.incomeSource.w, h: fTable.h }, sourcesText, `page2.family.${i}.incomeSource`, overrides, { align: 'center' });
    pushText(ops, 2, { x: fTable.annualIncome.x, top, w: fTable.annualIncome.w, h: fTable.h }, formatIndianCurrency(m.annualIncome), `page2.family.${i}.annualIncome`, overrides, { align: 'center' });
  }

  pushText(ops, 2, L.page2.totalMembers, summary.totalMembers, 'page2.totalMembers', overrides);
  pushText(ops, 2, L.page2.earningMembers, summary.earningMembers, 'page2.earningMembers', overrides);
  pushText(ops, 2, L.page2.totalFamilyIncome, formatIndianCurrency(summary.totalIncome), 'page2.totalFamilyIncome', overrides);
  pushText(ops, 2, L.page2.applicantOwnIncome, formatIndianCurrency(summary.applicantIncome), 'page2.applicantOwnIncome', overrides);
  pushText(ops, 2, L.page2.parentsIncome, formatIndianCurrency(summary.parentsIncome), 'page2.parentsIncome', overrides);
  pushText(ops, 2, L.page2.otherMembersIncome, formatIndianCurrency(summary.otherMembersIncome), 'page2.otherMembersIncome', overrides);

  pushText(ops, 2, L.page2.electricityConsumerNo, elec.consumerNo, 'page2.electricityConsumerNo', overrides);
  const elecConsumerInfo = joinNonEmpty([elec.consumerName, elec.consumerAddress]);
  pushText(ops, 2, L.page2.electricityConsumerNameAddress, elecConsumerInfo, 'page2.electricityConsumerNameAddress', overrides);
  pushText(ops, 2, L.page2.electricityLatestAmount, formatIndianCurrency(elec.latestAmount), 'page2.electricityLatestAmount', overrides);

  // ── Page 3: Appendix 2 (Self-Declaration — auto-synced) ──────────────
  const prevFy = getPreviousFinancialYear(app.financialYear) || app.financialYear;
  pushText(ops, 3, L.page3.declApplicantName, applicant.fullName, 'page3.declApplicantName', overrides);
  pushText(ops, 3, L.page3.declAge, applicant.age, 'page3.declAge', overrides, { align: 'center' });
  pushText(ops, 3, L.page3.declOccupation, occ.type, 'page3.declOccupation', overrides);
  pushText(ops, 3, L.page3.declAddress, applicant.fullAddress, 'page3.declAddress', overrides);
  pushText(ops, 3, L.page3.declTotalMembers, summary.totalMembers, 'page3.declTotalMembers', overrides, { align: 'center' });
  pushText(ops, 3, L.page3.declEarningMembers, summary.earningMembers, 'page3.declEarningMembers', overrides, { align: 'center' });
  pushText(ops, 3, L.page3.declPrevFy, prevFy, 'page3.declPrevFy', overrides, { align: 'center' });
  pushText(ops, 3, L.page3.declTotalIncome, formatIndianCurrency(summary.totalIncome).replace('/-', ''), 'page3.declTotalIncome', overrides, { align: 'center' });
  pushText(ops, 3, L.page3.declTotalIncomeWords, summary.totalIncomeWords.replace(/\s*પુરા$|\s*પૂરા$/, ''), 'page3.declTotalIncomeWords', overrides);

  pushText(ops, 3, L.page3.declFooterName, applicant.fullName, 'page3.declFooterName', overrides);
  pushText(ops, 3, L.page3.declFooterAppNo, app.applicationNumber, 'page3.declFooterAppNo', overrides);
  pushText(ops, 3, L.page3.declFooterAppDate, app.applicationDate, 'page3.declFooterAppDate', overrides);

  return ops;
}
