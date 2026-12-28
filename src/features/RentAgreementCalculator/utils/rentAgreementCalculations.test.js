import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRentAgreementMetrics } from './rentAgreementCalculations.js';

test('10-year lease uses actual combined stamp duty when rent (2.8%) + deposit (4.9%) exceeds 14,000', () => {
  // avg 10yr rent = 30,000 * 12 = 360,000 -> 2.8% = 10,080 (< 14,000 alone)
  // deposit = 100,000 -> 4.9% = 4,900
  // actualStampDuty = 10,080 + 4,900 = 14,980 (> 14,000), so totalStampDuty must be 14,980, NOT 14,000 + 4,900
  const result = calculateRentAgreementMetrics({
    rentAmount: 30000,
    years: 10,
    increasePercent: 0,
    agreementType: 'Commercial',
    deposit: 100000,
    gstInput: 0,
    taxInput: 0,
  });

  assert.equal(Math.round(result.calculatedStampDutyRent), 10080);
  assert.equal(Math.round(result.stampDutyDeposit), 4900);
  assert.equal(Math.round(result.actualStampDuty), 14980);
  assert.equal(result.minStampDuty, 14000);
  assert.equal(Math.round(result.totalStampDuty), 14980);
});

test('10-year lease uses 14,000 minimum when combined actual stamp duty is less than 14,000', () => {
  // avg 10yr rent = 20,000 * 12 = 240,000 -> 2.8% = 6,720
  // deposit = 50,000 -> 4.9% = 2,450
  // actualStampDuty = 9,170 (< 14,000) -> totalStampDuty = 14,000
  const result = calculateRentAgreementMetrics({
    rentAmount: 20000,
    years: 10,
    increasePercent: 0,
    agreementType: 'Commercial',
    deposit: 50000,
  });

  assert.equal(Math.round(result.actualStampDuty), 9170);
  assert.equal(result.totalStampDuty, 14000);
});

test('10-year lease includes GST and Tax inside 2.8% rent component before adding deposit 4.9%', () => {
  // avg 10yr rent = 25,000 * 12 = 300,000; tax = 50,000; gst = 50,000 -> base = 400,000 -> 2.8% = 11,200
  // deposit = 100,000 -> 4.9% = 4,900
  // actualStampDuty = 16,100 (> 14,000) -> totalStampDuty = 16,100
  const result = calculateRentAgreementMetrics({
    rentAmount: 25000,
    years: 10,
    increasePercent: 0,
    agreementType: 'Residence',
    deposit: 100000,
    gstInput: 50000,
    taxInput: 50000,
  });

  assert.equal(Math.round(result.calculatedStampDutyRent), 11200);
  assert.equal(Math.round(result.actualStampDuty), 16100);
  assert.equal(Math.round(result.totalStampDuty), 16100);
});

test('zero deposit behaves identically to minimum check on rent stamp duty', () => {
  const result = calculateRentAgreementMetrics({
    rentAmount: 10000,
    years: 10,
    increasePercent: 0,
    agreementType: 'Commercial',
    deposit: 0,
  });

  assert.equal(Math.round(result.calculatedStampDutyRent), 3360);
  assert.equal(result.stampDutyDeposit, 0);
  assert.equal(result.totalStampDuty, 14000);
});

test('5-year Commercial lease uses 1.4% + deposit 4.9% against min 7,000', () => {
  // avg 5yr rent = 30,000 * 12 = 360,000 -> 1.4% = 5,040
  // deposit = 100,000 -> 4.9% = 4,900
  // actual = 9,940 (> 7,000) -> 9,940
  const aboveMin = calculateRentAgreementMetrics({
    rentAmount: 30000,
    years: 5,
    increasePercent: 0,
    agreementType: 'Commercial',
    deposit: 100000,
  });
  assert.equal(aboveMin.stampDutyRentPercent, 1.4);
  assert.equal(aboveMin.minStampDuty, 7000);
  assert.equal(Math.round(aboveMin.calculatedStampDutyRent), 5040);
  assert.equal(Math.round(aboveMin.actualStampDuty), 9940);
  assert.equal(Math.round(aboveMin.totalStampDuty), 9940);

  // avg 5yr rent = 15,000 * 12 = 180,000 -> 1.4% = 2,520
  // deposit = 50,000 -> 4.9% = 2,450
  // actual = 4,970 (< 7,000) -> 7,000
  const belowMin = calculateRentAgreementMetrics({
    rentAmount: 15000,
    years: 5,
    increasePercent: 0,
    agreementType: 'Commercial',
    deposit: 50000,
  });
  assert.equal(Math.round(belowMin.actualStampDuty), 4970);
  assert.equal(belowMin.totalStampDuty, 7000);
});

test('5-year Residence lease keeps min 1,400 against combined actual stamp duty', () => {
  const belowMin = calculateRentAgreementMetrics({
    rentAmount: 5000,
    years: 3,
    increasePercent: 0,
    agreementType: 'Residence',
    deposit: 0,
  });
  assert.equal(belowMin.stampDutyRentPercent, 1.4);
  assert.equal(belowMin.minStampDuty, 1400);
  assert.equal(Math.round(belowMin.actualStampDuty), 840);
  assert.equal(belowMin.totalStampDuty, 1400);

  const aboveMin = calculateRentAgreementMetrics({
    rentAmount: 10000,
    years: 3,
    increasePercent: 0,
    agreementType: 'Residence',
    deposit: 20000,
  });
  // 120,000 * 1.4% = 1,680 + 20,000 * 4.9% = 980 -> 2,660 (> 1,400)
  assert.equal(Math.round(aboveMin.actualStampDuty), 2660);
  assert.equal(Math.round(aboveMin.totalStampDuty), 2660);
});
