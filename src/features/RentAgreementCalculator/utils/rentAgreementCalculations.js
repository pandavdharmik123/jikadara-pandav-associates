/**
 * Compute lease breakdown, registration fee, and stamp duty for Rent Agreement.
 *
 * Minimum stamp duty (minStampDuty) applies to the combined actual stamp duty:
 *   actualStampDuty = calculatedStampDutyRent + stampDutyDeposit
 * so `totalStampDuty = max(actualStampDuty, minStampDuty)`.
 */
export function calculateRentAgreementMetrics({
  rentAmount = 0,
  years = 0,
  increasePercent = 0,
  agreementType = 'Residence',
  deposit = 0,
  gstInput = 0,
  taxInput = 0,
  noOfPages = 0,
  advocateFee = 0,
  customFields = [],
} = {}) {
  const yearlyData = [];
  let currentRent = Number(rentAmount) || 0;
  let totalRentForYears = 0;

  for (let i = 1; i <= years; i += 1) {
    if (i > 1) {
      currentRent = currentRent + (currentRent * increasePercent) / 100;
    }
    const totalPerYear = currentRent * 12;
    totalRentForYears += totalPerYear;

    yearlyData.push({
      year: i,
      rentOnMonth: currentRent,
      totalPerYear,
    });
  }

  const avgNYear = years > 0 ? totalRentForYears / years : 0;
  const totalRentForDeedAvej = avgNYear + deposit + gstInput + taxInput;

  const regFeePercent = years > 10 ? 2 : 1;
  const regFee = totalRentForDeedAvej * (regFeePercent / 100);
  const stampDutyDeposit = deposit * 0.049;

  let stampDutyRentPercent = 0;
  let minStampDuty = 0;

  if (years >= 1 && years <= 5) {
    stampDutyRentPercent = 1.4;
    minStampDuty = agreementType === 'Residence' ? 1400 : 7000;
  } else if (years > 5 && years <= 15) {
    stampDutyRentPercent = 2.8;
    minStampDuty = 14000;
  } else if (years > 15 && years <= 30) {
    stampDutyRentPercent = 4.2;
    minStampDuty = 28000;
  } else if (years > 30 && years <= 99) {
    stampDutyRentPercent = 3.5;
    minStampDuty = 0;
  } else if (years > 99) {
    stampDutyRentPercent = 4.9;
    minStampDuty = 0;
  }

  const calculatedStampDutyRent = (avgNYear + gstInput + taxInput) * (stampDutyRentPercent / 100);
  const actualStampDuty = calculatedStampDutyRent + stampDutyDeposit;
  const totalStampDuty = minStampDuty > 0 ? Math.max(actualStampDuty, minStampDuty) : actualStampDuty;

  const pageFeeAmount = noOfPages * 20;
  const indexCopy = 600;
  const administrativeExp = 1000;
  const customFieldsTotal = (Array.isArray(customFields) ? customFields : []).reduce(
    (sum, f) => sum + (Number(f?.value) || 0),
    0
  );
  const totalCost =
    totalStampDuty +
    regFee +
    pageFeeAmount +
    indexCopy +
    administrativeExp +
    advocateFee +
    customFieldsTotal;

  return {
    yearlyData,
    totalRentForYears,
    avgNYear,
    totalRentForDeedAvej,
    regFeePercent,
    regFee,
    stampDutyDeposit,
    stampDutyRentPercent,
    minStampDuty,
    calculatedStampDutyRent,
    actualStampDuty,
    totalStampDuty,
    pageFeeAmount,
    indexCopy,
    administrativeExp,
    customFieldsTotal,
    totalCost,
  };
}
