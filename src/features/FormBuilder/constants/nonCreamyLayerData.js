/**
 * Centralized state schema & validation for the Non-Creamy Layer Certificate
 * Form Builder (based on Non-Cre Form 2025-26.pdf, 8 pages).
 *
 * Common applicant details (`applicant`, `application`, `income.annualFamilyIncome`)
 * are stored once and mapped to every corresponding PDF occurrence.
 */

export function createEmptyFamilyMember() {
  return {
    name: '',
    age: '',
    relation: '',
    occupation: '',
  };
}

export function createEmptySchoolRecord() {
  return {
    studentName: '',
    address: '',
    grNumber: '',
    dob: '',
    casteSubCaste: '',
    remarks: '',
  };
}

export function createEmptyYearlyBreakdown(yearLabel = '') {
  return {
    yearLabel,
    salary: '',
    business: '',
    profession: '',
    agriculture: '',
    wealthIncome: '',
    otherIncome: '',
    totalIncome: '',
    eligibleIncome: '',
  };
}

export function createNonCreamyLayerData() {
  return {
    // 1. Centralized Common Fields (Single Source of Truth)
    applicant: {
      fullName: '',
      fatherName: '',
      motherName: '',
      address: '',
      religion: '',
      caste: '',
      subCaste: '',
      occupation: '',
    },
    application: {
      financialYear: '2025-26',
      taluka: '',
      district: '',
      place: '',
      date: '',
    },
    income: {
      annualFamilyIncome: '',
      annualFamilyIncomeWords: '',
      isTaxPayer: '',
      aboveWealthTaxLimit: '',
      otherInfo: '',
    },

    // 2. Page 1: Personal Details
    personal: {
      dob: '',
      birthPlace: '',
      sameAsCurrentAddress: true,
      permanentAddress: '',
      phone: '',
      spouseName: '',
    },

    // 3. Pages 1–2: Employment & Professional Status
    employment: {
      constitutionalPost: '',
      constitutionalPostDate: '',
      govtDob: '',
      govtOffice: '',
      govtDesignation: '',
      govtPayScale: '',
      govtJoiningDate: '',
      govtClass1Promotion: '',
      intlOrgName: '',
      intlDesignation: '',
      intlFromDate: '',
      intlToDate: '',
      deceasedParent: '',
      deathDate: '',
      incapacitationRemovalDate: '',
      incapacitationDetails: '',
      psuName: '',
      psuJoinDate: '',
      psuDesignation: '',
      psuPayScale: '',
      psuAnnualSalary: '',
      psuFamilyIncome: '',
      privateName: '',
      privateJoinDate: '',
      privateDesignation: '',
      privatePayScale: '',
      privateAnnualSalary: '',
      privateFamilyIncome: '',
      armedRank: '',
      armedPayScale: '',
      armedJoinDate: '',
      tradeDetails: '',
      professionDetails: '',
    },

    // 4. Pages 2–3: Property & Wealth Details
    property: {
      agriVillage: '',
      agriArea: '',
      agriIrrigatedArea: '',
      irrigatedType1: '',
      irrigatedType2: '',
      irrigatedType3: '',
      unirrigatedArea: '',
      unirrigatedType1: '',
      unirrigatedType2: '',
      unirrigatedType3: '',
      ceilingPct4: '',
      convertedTotal5: '',
      totalCeilingPct6: '',
      plantationCoffee: '',
      plantationCoffeePlace: '',
      plantationCoffeeArea: '',
      plantationFruit: '',
      plantationFruitPlace: '',
      plantationFruitArea: '',
      urbanPlace: '',
      urbanDetails: '',
      urbanUse: '',
    },

    // 5. Pages 4–5: Talati / Mamlatdar & Statement Declarations
    declarations: {
      memoNumber: '',
      memoDate: '',
      talatiReportDate: '',
      talatiMamlatdarTitle: '',
      talatiOfficePlace: '',
      statementAge: '',
      nativePlace: '',
      courseOrPurpose: '',
      statementPropertyPlace: '',
      statementPropertyDetails: '',
      statementOtherAssetStatus: '',
      statementPropertyIncome: '',
    },

    // 6. Page 6: Appendix-3 Panchanamu & Family Members
    panchanamu: {
      panch1: { name: '', age: '', occupation: '', address: '' },
      panch2: { name: '', age: '', occupation: '', address: '' },
      yearsLiving: '',
      familyMembers: [createEmptyFamilyMember(), createEmptyFamilyMember()],
    },

    // 7. Page 6–7: Appendix-6 School Certificate
    school: {
      schoolName: '',
      schoolPlace: '',
      schoolTaluka: '',
      schoolDistrict: '',
      certificateDate: '',
      records: [createEmptySchoolRecord()],
    },

    // 8. Pages 7–8: Affidavit & 3-Year Income Breakdown
    affidavit: {
      age: '',
      clause5Post: '',
      wealthAssetValue: '',
      yearlyBreakdown: [
        createEmptyYearlyBreakdown('2022-23'),
        createEmptyYearlyBreakdown('2023-24'),
        createEmptyYearlyBreakdown('2024-25'),
      ],
    },
  };
}

const isBlank = (v) => !String(v || '').trim();

export function validateNonCreamyLayer(data) {
  const errors = {};
  if (isBlank(data?.applicant?.fullName)) {
    errors['applicant.fullName'] = 'Applicant full name is required';
  }
  if (isBlank(data?.applicant?.fatherName)) {
    errors['applicant.fatherName'] = "Father's full name is required";
  }
  if (isBlank(data?.applicant?.motherName)) {
    errors['applicant.motherName'] = "Mother's full name is required";
  }
  if (isBlank(data?.applicant?.address)) {
    errors['applicant.address'] = 'Residential address is required';
  }
  if (isBlank(data?.income?.annualFamilyIncome)) {
    errors['income.annualFamilyIncome'] = 'Annual family income is required';
  }
  if (isBlank(data?.application?.financialYear)) {
    errors['application.financialYear'] = 'Financial year is required';
  }
  return errors;
}
