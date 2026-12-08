import { NON_CREAMY_LAYER_LAYOUT } from '../constants/nonCreamyLayerLayout';
import { fitGhanshyamText, fitGhanshyamBlock } from '../constants/propertyTaxFont';
import { convertUnicodeToGhanshyamLegacy } from '../../../utils/ghanshyamLegacy';

const GHANSHYAM_FONT = "'Ghanshyam', sans-serif";
const GUJARATI_RE = /[\u0A80-\u0AFF]/;

function hasGujarati(text) {
  return GUJARATI_RE.test(String(text || ''));
}

function fitAsciiText(text, maxWidth, maxSize = 11, minSize = 6.5) {
  const len = String(text || '').length || 1;
  const approxPerChar = 0.54;
  const ideal = maxWidth / (len * approxPerChar);
  return Math.max(minSize, Math.min(maxSize, Math.round(ideal * 10) / 10));
}

function prepareText(rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return null;
  if (hasGujarati(raw)) {
    return {
      text: convertUnicodeToGhanshyamLegacy(raw),
      isGujarati: true,
    };
  }
  return { text: raw, isGujarati: false };
}

function pushText(ops, page, box, rawValue, options = {}) {
  const prepared = prepareText(rawValue);
  if (!prepared || !box) return;
  const maxSize = options.maxSize ?? 11;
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
    align: options.align || 'left',
    ...(prepared.isGujarati ? { fontFamily: GHANSHYAM_FONT } : {}),
  });
}

function pushBlock(ops, page, box, rawValue, options = {}) {
  const prepared = prepareText(rawValue);
  if (!prepared || !box) return;
  const maxSize = options.maxSize ?? 10.5;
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
      align: options.align || 'left',
      fontFamily: GHANSHYAM_FONT,
    });
    return;
  }

  // Simple word-wrap for ASCII blocks
  const size = Math.min(maxSize, 10);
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
    align: options.align || 'left',
  });
}

function parseFyParts(fy) {
  const cleaned = String(fy || '').trim();
  const match = cleaned.match(/(\d{2,4})\s*[-/]\s*(\d{2,4})/);
  if (!match) return { full: cleaned, start2: '', end2: '' };
  return {
    full: cleaned,
    start2: match[1].slice(-2),
    end2: match[2].slice(-2),
  };
}

function joinNonEmpty(parts, sep = ' / ') {
  return parts.map((p) => String(p || '').trim()).filter(Boolean).join(sep);
}

/**
 * Build overlay operations for all 8 pages of Non-Cre Form 2025-26.pdf.
 * Every repeated field reads strictly from the centralized state.
 */
export function buildNonCreamyLayerOverlays(data = {}) {
  const ops = [];
  const L = NON_CREAMY_LAYER_LAYOUT;

  const applicant = data.applicant || {};
  const application = data.application || {};
  const income = data.income || {};
  const personal = data.personal || {};
  const employment = data.employment || {};
  const property = data.property || {};
  const declarations = data.declarations || {};
  const panchanamu = data.panchanamu || {};
  const school = data.school || {};
  const affidavit = data.affidavit || {};

  const fullName = applicant.fullName || '';
  const fatherName = applicant.fatherName || '';
  const motherName = applicant.motherName || '';
  const address = applicant.address || '';
  const annualIncome = income.annualFamilyIncome || '';
  const annualIncomeWords = income.annualFamilyIncomeWords || '';
  const fy = parseFyParts(application.financialYear);

  const permanentAddress = personal.sameAsCurrentAddress
    ? address
    : personal.permanentAddress || '';

  // ── Page 1: Main Application ────────────────────────────────────────
  pushText(ops, 1, L.page1.taluka, application.taluka);
  pushText(ops, 1, L.page1.district, application.district);
  pushText(ops, 1, L.page1.applicantFullName, fullName);
  pushText(
    ops,
    1,
    L.page1.dobAndBirthPlace,
    joinNonEmpty([personal.dob, personal.birthPlace])
  );
  pushText(ops, 1, L.page1.currentAddress, address, { maxSize: 10 });
  pushText(ops, 1, L.page1.permanentAddress, permanentAddress, { maxSize: 10 });
  pushText(ops, 1, L.page1.phone, personal.phone);
  pushText(
    ops,
    1,
    L.page1.religionCasteSubCaste,
    joinNonEmpty([applicant.religion, applicant.caste, applicant.subCaste])
  );
  pushText(ops, 1, L.page1.occupation, applicant.occupation);
  pushText(ops, 1, L.page1.fatherName, fatherName);
  pushText(ops, 1, L.page1.motherName, motherName);
  pushText(ops, 1, L.page1.spouseName, personal.spouseName);

  pushText(ops, 1, L.page1.constitutionalPost, employment.constitutionalPost);
  pushText(ops, 1, L.page1.constitutionalPostDate, employment.constitutionalPostDate);
  pushText(ops, 1, L.page1.govtDob, employment.govtDob);
  pushBlock(ops, 1, L.page1.govtOffice, employment.govtOffice, { maxSize: 9.5 });
  pushText(ops, 1, L.page1.govtDesignation, employment.govtDesignation);
  pushText(ops, 1, L.page1.govtPayScale, employment.govtPayScale);
  pushText(ops, 1, L.page1.govtJoiningDate, employment.govtJoiningDate);
  pushText(ops, 1, L.page1.govtClass1Promotion, employment.govtClass1Promotion);

  // ── Page 2: Employment & Agricultural Land ──────────────────────────
  pushText(ops, 2, L.page2.intlOrgName, employment.intlOrgName);
  pushText(ops, 2, L.page2.intlDesignation, employment.intlDesignation);
  pushText(ops, 2, L.page2.intlFromDate, employment.intlFromDate);
  pushText(ops, 2, L.page2.intlToDate, employment.intlToDate);
  pushText(ops, 2, L.page2.deceasedParent, employment.deceasedParent);
  pushText(ops, 2, L.page2.deathDate, employment.deathDate);
  pushText(ops, 2, L.page2.incapacitationRemovalDate, employment.incapacitationRemovalDate);
  pushText(ops, 2, L.page2.incapacitationDetails, employment.incapacitationDetails);

  pushText(ops, 2, L.page2.psuName, employment.psuName);
  pushText(ops, 2, L.page2.psuJoinDate, employment.psuJoinDate);
  pushText(ops, 2, L.page2.psuDesignation, employment.psuDesignation);
  pushText(ops, 2, L.page2.psuPayScale, employment.psuPayScale);
  pushText(ops, 2, L.page2.psuAnnualSalary, employment.psuAnnualSalary);
  pushText(ops, 2, L.page2.psuFamilyIncome, employment.psuFamilyIncome);

  pushText(ops, 2, L.page2.privateName, employment.privateName);
  pushText(ops, 2, L.page2.privateJoinDate, employment.privateJoinDate);
  pushText(ops, 2, L.page2.privateDesignation, employment.privateDesignation);
  pushText(ops, 2, L.page2.privatePayScale, employment.privatePayScale);
  pushText(ops, 2, L.page2.privateAnnualSalary, employment.privateAnnualSalary);
  pushText(ops, 2, L.page2.privateFamilyIncome, employment.privateFamilyIncome);

  pushText(ops, 2, L.page2.armedRank, employment.armedRank);
  pushText(ops, 2, L.page2.armedPayScale, employment.armedPayScale);
  pushText(ops, 2, L.page2.armedJoinDate, employment.armedJoinDate);

  pushBlock(ops, 2, L.page2.tradeDetails, employment.tradeDetails, { maxSize: 9.5 });
  pushText(ops, 2, L.page2.professionDetails, employment.professionDetails);

  pushText(ops, 2, L.page2.agriVillage, property.agriVillage);
  pushText(ops, 2, L.page2.agriArea, property.agriArea);
  pushText(ops, 2, L.page2.agriIrrigatedArea, property.agriIrrigatedArea);

  // ── Page 3: Land (cont.), Plantation, Urban, Income/Wealth ──────────
  pushText(ops, 3, L.page3.irrigatedType1, property.irrigatedType1);
  pushText(ops, 3, L.page3.irrigatedType2, property.irrigatedType2);
  pushText(ops, 3, L.page3.irrigatedType3, property.irrigatedType3);
  pushText(ops, 3, L.page3.unirrigatedArea, property.unirrigatedArea);
  pushText(ops, 3, L.page3.unirrigatedType1, property.unirrigatedType1);
  pushText(ops, 3, L.page3.unirrigatedType2, property.unirrigatedType2);
  pushText(ops, 3, L.page3.unirrigatedType3, property.unirrigatedType3);

  pushText(ops, 3, L.page3.plantationCoffee, property.plantationCoffee);
  pushText(ops, 3, L.page3.plantationCoffeePlace, property.plantationCoffeePlace);
  pushText(ops, 3, L.page3.plantationCoffeeArea, property.plantationCoffeeArea);
  pushText(ops, 3, L.page3.plantationFruit, property.plantationFruit);
  pushText(ops, 3, L.page3.plantationFruitPlace, property.plantationFruitPlace);
  pushText(ops, 3, L.page3.plantationFruitArea, property.plantationFruitArea);

  pushText(ops, 3, L.page3.urbanPlace, property.urbanPlace);
  pushText(ops, 3, L.page3.urbanDetails, property.urbanDetails);
  pushText(ops, 3, L.page3.urbanUse, property.urbanUse);

  // Centralized Annual Family Income
  pushText(ops, 3, L.page3.annualFamilyIncome, annualIncome, { maxSize: 10 });
  pushText(ops, 3, L.page3.isTaxPayer, income.isTaxPayer, { maxSize: 10 });
  pushText(ops, 3, L.page3.aboveWealthTaxLimit, income.aboveWealthTaxLimit, { maxSize: 10 });
  pushBlock(ops, 3, L.page3.otherInfo, income.otherInfo, { maxSize: 9.5 });

  // ── Page 4: Applicant Undertaking ───────────────────────────────────
  pushText(ops, 4, L.page4.place, application.place);
  pushText(ops, 4, L.page4.date, application.date);

  // ── Page 5: Talati / Mamlatdar & Statement ──────────────────────────
  pushText(ops, 5, L.page5.memoNumber, declarations.memoNumber, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.memoOffice, declarations.talatiOfficePlace || application.district, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.memoDate, declarations.memoDate, { maxSize: 9.5 });

  pushText(ops, 5, L.page5.talatiTaluka, application.taluka, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.talatiApplicantName, fullName, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.talatiAddress, address, { maxSize: 8.5 });
  pushText(ops, 5, L.page5.talatiDate, declarations.talatiReportDate || application.date, { maxSize: 9 });
  pushText(ops, 5, L.page5.talatiMamlatdarTitle, declarations.talatiMamlatdarTitle, { maxSize: 9 });
  pushText(ops, 5, L.page5.talatiFatherName, fatherName, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.talatiOccupation, applicant.occupation, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.talatiFy, fy.start2 && fy.end2 ? `${fy.start2}-${fy.end2}` : fy.full, { maxSize: 9 });
  pushText(ops, 5, L.page5.talatiIncome, annualIncome, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.talatiIncomeWords, annualIncomeWords, { maxSize: 9 });
  pushText(ops, 5, L.page5.talatiCaste, applicant.caste, { maxSize: 9.5 });

  // Statement (Father/Parent answers)
  pushText(ops, 5, L.page5.stmtPersonName, fatherName, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtAge, declarations.statementAge, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtOccupation1, applicant.occupation, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtAddress1, address, { maxSize: 9 });
  pushText(ops, 5, L.page5.stmtTaluka, application.taluka, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtNativePlace, declarations.nativePlace, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtAddress2, address, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtCaste, applicant.caste, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtApplicantName, fullName, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtCourseOrPurpose, declarations.courseOrPurpose, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtOccupation2, applicant.occupation, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtFyStart1, fy.start2, { maxSize: 9 });
  pushText(ops, 5, L.page5.stmtFyEnd1, fy.end2, { maxSize: 9 });
  pushText(ops, 5, L.page5.stmtIncome1, annualIncome, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtIncomeWords, annualIncomeWords, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtPropPlace, declarations.statementPropertyPlace, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtPropDetails, declarations.statementPropertyDetails, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtOtherAssetStatus, declarations.statementOtherAssetStatus, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtPropIncome, declarations.statementPropertyIncome, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtFyStart2, fy.start2, { maxSize: 9 });
  pushText(ops, 5, L.page5.stmtFyEnd2, fy.end2, { maxSize: 9 });
  pushText(ops, 5, L.page5.stmtIncome2, annualIncome, { maxSize: 9.5 });
  pushText(ops, 5, L.page5.stmtSignerName, fatherName, { maxSize: 9.5 });

  // ── Page 6: Appendix-3 Panchanamu & Appendix-6 School Certificate ───
  const p1 = panchanamu.panch1 || {};
  const p2 = panchanamu.panch2 || {};
  pushText(ops, 6, L.page6.panch1.name, p1.name, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panch1.age, p1.age, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panch1.occupation, p1.occupation, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panch1.address, p1.address, { maxSize: 9.5 });

  pushText(ops, 6, L.page6.panch2.name, p2.name, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panch2.age, p2.age, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panch2.occupation, p2.occupation, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panch2.address, p2.address, { maxSize: 9.5 });

  pushText(ops, 6, L.page6.panchFatherName, fatherName, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panchAddress, address, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panchYearsLiving, panchanamu.yearsLiving, { maxSize: 9.5, align: 'center' });
  pushText(ops, 6, L.page6.panchOccupation, applicant.occupation, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panchApplicantName, fullName, { maxSize: 9.5 });

  const familyMembers = Array.isArray(panchanamu.familyMembers) ? panchanamu.familyMembers : [];
  const fTable = L.page6.familyTable;
  fTable.rowsTop.forEach((top, idx) => {
    const member = familyMembers[idx];
    if (!member) return;
    const hasAny = member.name || member.age || member.relation || member.occupation;
    if (!hasAny) return;
    pushText(ops, 6, { x: fTable.srNo.x, top, w: fTable.srNo.w, h: fTable.h }, String(idx + 1), { align: 'center', maxSize: 9.5 });
    pushText(ops, 6, { x: fTable.name.x, top, w: fTable.name.w, h: fTable.h }, member.name, { maxSize: 9.5 });
    pushText(ops, 6, { x: fTable.age.x, top, w: fTable.age.w, h: fTable.h }, member.age, { align: 'center', maxSize: 9.5 });
    pushText(ops, 6, { x: fTable.relation.x, top, w: fTable.relation.w, h: fTable.h }, member.relation, { align: 'center', maxSize: 9.5 });
    pushText(ops, 6, { x: fTable.occupation.x, top, w: fTable.occupation.w, h: fTable.h }, member.occupation, { maxSize: 9 });
  });

  pushText(ops, 6, L.page6.panchDate, application.date, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.panchPlace, application.place, { maxSize: 9.5 });

  pushText(ops, 6, L.page6.schoolName, school.schoolName, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.schoolPlace, school.schoolPlace, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.schoolTaluka, school.schoolTaluka, { maxSize: 9.5 });
  pushText(ops, 6, L.page6.schoolDistrict, school.schoolDistrict, { maxSize: 9.5 });

  const schoolRecords = Array.isArray(school.records) ? school.records : [];
  const sTable = L.page6.schoolTable;
  for (let i = 0; i < Math.min(sTable.maxRows, schoolRecords.length); i += 1) {
    const rec = schoolRecords[i];
    if (!rec) continue;
    const hasAny = rec.studentName || rec.address || rec.grNumber || rec.casteSubCaste || rec.remarks || rec.dob;
    if (!hasAny) continue;
    const top = sTable.startTop + i * sTable.rowStep;
    const studentLabel = joinNonEmpty([rec.studentName, rec.address], ', ');
    const remarksLabel = joinNonEmpty([rec.dob ? `DOB: ${rec.dob}` : '', rec.remarks], ' | ');
    pushText(ops, 6, { x: sTable.srNo.x, top, w: sTable.srNo.w, h: sTable.h }, String(i + 1), { align: 'center', maxSize: 9.5 });
    pushText(ops, 6, { x: sTable.name.x, top, w: sTable.name.w, h: sTable.h }, studentLabel, { maxSize: 8.5 });
    pushText(ops, 6, { x: sTable.grNo.x, top, w: sTable.grNo.w, h: sTable.h }, rec.grNumber, { align: 'center', maxSize: 9 });
    pushText(ops, 6, { x: sTable.caste.x, top, w: sTable.caste.w, h: sTable.h }, rec.casteSubCaste, { align: 'center', maxSize: 8.5 });
    pushText(ops, 6, { x: sTable.remarks.x, top, w: sTable.remarks.w, h: sTable.h }, remarksLabel, { maxSize: 8.5 });
  }

  // ── Page 7: School Cert Date + Affidavit ────────────────────────────
  pushText(ops, 7, L.page7.certificateDate, school.certificateDate || application.date, { maxSize: 9.5 });
  pushText(ops, 7, L.page7.affidavitFatherName, fatherName, { maxSize: 9.5 });
  pushText(ops, 7, L.page7.affidavitAge, affidavit.age || declarations.statementAge, { maxSize: 9.5, align: 'center' });
  pushText(ops, 7, L.page7.affidavitReligion, applicant.religion, { maxSize: 9.5, align: 'center' });
  pushText(ops, 7, L.page7.affidavitCaste, applicant.caste, { maxSize: 9.5, align: 'center' });
  pushText(ops, 7, L.page7.affidavitSubCaste, applicant.subCaste, { maxSize: 9.5, align: 'center' });
  pushText(ops, 7, L.page7.affidavitOccupation, applicant.occupation, { maxSize: 9.5, align: 'center' });
  pushText(ops, 7, L.page7.affidavitAddress, address, { maxSize: 9 });
  pushText(ops, 7, L.page7.affidavitApplicantName, fullName, { maxSize: 9.5 });
  pushText(ops, 7, L.page7.clause5Post, affidavit.clause5Post, { maxSize: 9 });

  // ── Page 8: 3-Year Income Breakdown Table & Signatures ──────────────
  const breakdown = Array.isArray(affidavit.yearlyBreakdown) ? affidavit.yearlyBreakdown : [];
  const iTable = L.page8.incomeTable;
  pushText(ops, 8, iTable.wealthAssetValue, affidavit.wealthAssetValue, { maxSize: 8.5, align: 'center' });

  iTable.fyCols.forEach((col, idx) => {
    const yr = breakdown[idx];
    if (!yr) return;
    pushText(
      ops,
      8,
      { x: col.x, top: iTable.yearHeaderTop, w: col.w, h: iTable.yearHeaderH },
      yr.yearLabel,
      { align: 'center', maxSize: 9.5 }
    );
    Object.entries(iTable.rows).forEach(([fieldKey, rowGeom]) => {
      pushText(
        ops,
        8,
        { x: col.x, top: rowGeom.top, w: col.w, h: rowGeom.h },
        yr[fieldKey],
        { align: 'center', maxSize: 9.5 }
      );
    });
  });

  pushText(ops, 8, L.page8.date, application.date, { maxSize: 9.5 });
  pushText(ops, 8, L.page8.place, application.place, { maxSize: 9.5 });

  return ops;
}
