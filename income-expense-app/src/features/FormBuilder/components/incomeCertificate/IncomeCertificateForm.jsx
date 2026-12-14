import { useState } from 'react';
import { Alert, Button, Collapse, Input, Radio, Select, Tag } from 'antd';
import {
  Briefcase,
  Building2,
  Calculator,
  FileCheck2,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { Field, GujaratiFontInput, SectionIcon } from '../nonCreamyLayer/FormPrimitives';
import {
  FAMILY_INCOME_SOURCE_OPTIONS,
  INCOME_CERTIFICATE_OCCUPATION_OPTIONS,
  INCOME_CERTIFICATE_PURPOSE_OPTIONS,
  createEmptyAgriLandRecord,
  createEmptyFamilyMember,
  getPreviousFinancialYear,
  resolveIncomeCertificateSummary,
} from '../../constants/incomeCertificateData';
import { formatIndianCurrency, numberToGujaratiRupeesWords } from '../../../../utils/gujaratiNumberToWords';

export default function IncomeCertificateForm({
  data,
  onChange,
  errors = {},
  showAllErrors = false,
  onFocusField,
}) {
  const [activeKeys, setActiveKeys] = useState([
    'application',
    'applicant',
    'purpose',
    'occupation',
    'family',
    'summary',
    'electricity',
    'declaration',
  ]);
  const [touched, setTouched] = useState({});

  const getError = (key) => (showAllErrors || touched[key] ? errors[key] : undefined);

  const handleUpdate = (section, field, value) => {
    const patch = field && typeof field === 'object' ? field : { [field]: value };
    setTouched((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((k) => {
        next[`${section}.${k}`] = true;
      });
      return next;
    });
    onChange({
      ...data,
      [section]: {
        ...(data?.[section] || {}),
        ...patch,
      },
    });
  };

  const handleAgriChange = (idx, field, value) => {
    const list = Array.isArray(data?.occupation?.agriculturalLands)
      ? data.occupation.agriculturalLands
      : [];
    const next = list.map((item, i) => (i === idx ? { ...item, [field]: value } : item));
    handleUpdate('occupation', 'agriculturalLands', next);
  };

  const handleFamilyChange = (nextMembers) => {
    onChange({
      ...data,
      familyMembers: nextMembers,
    });
  };

  const updateFamilyRow = (idx, field, value) => {
    const members = Array.isArray(data?.familyMembers) ? data.familyMembers : [];
    const next = members.map((m, i) => (i === idx ? { ...m, [field]: value } : m));
    handleFamilyChange(next);
  };

  const app = data?.application || {};
  const applicant = data?.applicant || {};
  const purpose = data?.purpose || {};
  const occ = data?.occupation || {};
  const elec = data?.electricity || {};
  const decl = data?.declaration || {};
  const members = Array.isArray(data?.familyMembers) ? data.familyMembers : [];
  const agriLands = Array.isArray(occ.agriculturalLands) ? occ.agriculturalLands : [];

  const summaryInfo = resolveIncomeCertificateSummary(data);
  const overrides = data?.summary?.overrides || {};

  const setSummaryOverride = (key, val) => {
    const nextOverrides = { ...overrides, [key]: true };
    const nextSummary = { ...(data?.summary || {}), [key]: val, overrides: nextOverrides };
    onChange({ ...data, summary: nextSummary });
  };

  const resetSummaryField = (key) => {
    const nextOverrides = { ...overrides };
    delete nextOverrides[key];
    const nextSummary = {
      ...(data?.summary || {}),
      [key]: String(summaryInfo.computed[key]),
      overrides: nextOverrides,
    };
    onChange({ ...data, summary: nextSummary });
  };

  const prevFy = getPreviousFinancialYear(app.financialYear) || app.financialYear || '____';

  const items = [
    {
      key: 'application',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Building2} />
          1. Application Details (અરજીની વિગતો)
        </span>
      ),
      children: (
        <div>
          <div className="fbs-grid-2">
            {/*
            <Field label="અરજી નંબર / Application Number" optional>
              <Input
                value={app.applicationNumber}
                onFocus={() => onFocusField?.('page1.applicationNumber')}
                onChange={(e) => handleUpdate('application', 'applicationNumber', e.target.value)}
                placeholder="e.g. IC/2026/001"
              />
            </Field>
            <Field label="અરજી તારીખ / Application Date" optional>
              <Input
                value={app.applicationDate}
                onFocus={() => onFocusField?.('page1.applicationDate')}
                onChange={(e) => handleUpdate('application', 'applicationDate', e.target.value)}
                placeholder="DD/MM/YYYY"
              />
            </Field>
            */}
            <Field label="નાણાકીય વર્ષ / Financial Year" required error={getError('application.financialYear')}>
              <Input
                value={app.financialYear}
                onFocus={() => onFocusField?.('page3.declPrevFy')}
                onChange={(e) => handleUpdate('application', 'financialYear', e.target.value)}
                placeholder="e.g. 2026-27"
                status={getError('application.financialYear') ? 'error' : undefined}
              />
            </Field>
            <Field label="વિસ્તાર / Application Area">
              <Radio.Group
                value={app.areaType || 'urban'}
                onChange={(e) => {
                  const areaType = e.target.value;
                  handleUpdate('application', {
                    areaType,
                    designatedOfficer: areaType === 'urban' ? 'mamlatdar' : 'tdo',
                  });
                }}
              >
                <Radio value="urban">શહેરી વિસ્તાર (Urban)</Radio>
                <Radio value="rural">ગ્રામ્ય વિસ્તાર (Rural)</Radio>
              </Radio.Group>
            </Field>
            <Field
              label={
                app.areaType === 'rural'
                  ? 'તાલુકા વિકાસ અધિકારીશ્રી કચેરી / TDO Office Name'
                  : 'મામલતદારશ્રી કચેરી / Mamlatdar Office Name'
              }
              optional
            >
              <GujaratiFontInput
                value={app.officeName}
                onChange={(val) => handleUpdate('application', 'officeName', val)}
                placeholder={app.areaType === 'rural' ? 'TDO office name' : 'Mamlatdar office name'}
              />
            </Field>
            {/*
            <Field label="તાલુકો / Taluka" optional>
              <GujaratiFontInput
                value={app.taluka}
                onChange={(val) => handleUpdate('application', 'taluka', val)}
                placeholder="Taluka"
              />
            </Field>
            */}
            <Field label="જિલ્લો / District" optional>
              <GujaratiFontInput
                value={app.district}
                onChange={(val) => handleUpdate('application', 'district', val)}
                placeholder="District"
              />
            </Field>
          </div>
        </div>
      ),
    },
    {
      key: 'applicant',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={User} />
          2. Applicant Information (અરજદારની માહિતી)
        </span>
      ),
      children: (
        <div>
          <div className="fbs-grid-2">
            <Field label="અરજદારનું પૂરું નામ (આધાર મુજબ) / Applicant Name" required error={getError('applicant.fullName')}>
              <GujaratiFontInput
                value={applicant.fullName}
                onChange={(val) => handleUpdate('applicant', 'fullName', val)}
                placeholder="Full name as per Aadhaar"
                status={getError('applicant.fullName') ? 'error' : undefined}
              />
            </Field>
            <Field label="ઉંમર / Age" optional>
              <Input
                value={applicant.age}
                onFocus={() => onFocusField?.('page3.declAge')}
                onChange={(e) => handleUpdate('applicant', 'age', e.target.value)}
                placeholder="e.g. 28"
              />
            </Field>
            <Field label="માતા/પિતા/પતિ/કાયદેસરના વાલીનું નામ / Guardian Name" required error={getError('applicant.guardianName')}>
              <GujaratiFontInput
                value={applicant.guardianName}
                onChange={(val) => handleUpdate('applicant', 'guardianName', val)}
                placeholder="Father / Mother / Husband / Guardian"
                status={getError('applicant.guardianName') ? 'error' : undefined}
              />
            </Field>
            {/*
            <Field label="નિરાધાર / અનાથ છે? / Orphan or Destitute?">
              <Radio.Group
                value={applicant.isOrphanOrDestitute || 'no'}
                onChange={(e) => handleUpdate('applicant', 'isOrphanOrDestitute', e.target.value)}
              >
                <Radio value="no">ના (No)</Radio>
                <Radio value="yes">હા (Yes)</Radio>
              </Radio.Group>
            </Field>
            */}
          </div>

          {applicant.isOrphanOrDestitute === 'yes' && (
            <Field label="કાયદેસરના વાલીનો આધાર નંબર / Legal Guardian Aadhaar Number" required error={getError('applicant.guardianAadhaar')}>
              <Input
                value={applicant.guardianAadhaar}
                onFocus={() => onFocusField?.('page1.guardianAadhaar')}
                onChange={(e) => handleUpdate('applicant', 'guardianAadhaar', e.target.value)}
                placeholder="12-digit Aadhaar number"
                maxLength={14}
                status={getError('applicant.guardianAadhaar') ? 'error' : undefined}
              />
            </Field>
          )}

          <Field label="(૩) અરજદારનું પૂરું સરનામું / Full Address" optional>
            <GujaratiFontInput
              value={applicant.fullAddress}
              onChange={(val) => {
                const prevFull = applicant.fullAddress || '';
                const curAddr = applicant.currentAddress || '';
                if (!curAddr || curAddr === prevFull) {
                  handleUpdate('applicant', { fullAddress: val, currentAddress: val });
                } else {
                  handleUpdate('applicant', 'fullAddress', val);
                }
              }}
              placeholder="Complete address"
            />
          </Field>

          <Field label="(૩)(અ) કાયમી સરનામું (આધાર મુજબ) / Permanent Address" optional>
            <GujaratiFontInput
              multiline
              rows={2}
              value={applicant.permanentAddress}
              onChange={(val) => handleUpdate('applicant', 'permanentAddress', val)}
              placeholder="Permanent address as per Aadhaar"
            />
          </Field>

          <Field label="(૩)(બ) હાલનું સરનામું / Current Address" optional>
            <GujaratiFontInput
              multiline
              rows={2}
              value={applicant.currentAddress}
              onChange={(val) => handleUpdate('applicant', 'currentAddress', val)}
              placeholder="Current residential address"
            />
          </Field>

          <div className="fbs-grid-2">
            {/*
            <Field label="હાલના સરનામાનો પુરાવો પ્રકાર / Proof Type" optional>
              <GujaratiFontInput
                value={applicant.currentAddressProofType}
                onChange={(val) => handleUpdate('applicant', 'currentAddressProofType', val)}
                placeholder="e.g. લાઈટ બિલ / રેશન કાર્ડ"
              />
            </Field>
            <Field label="પુરાવા નંબર / Proof Number" optional>
              <Input
                value={applicant.currentAddressProofNumber}
                onChange={(e) => handleUpdate('applicant', 'currentAddressProofNumber', e.target.value)}
                placeholder="Proof number"
              />
            </Field>
            <Field label="હાલનો જિલ્લો / Current District" optional>
              <GujaratiFontInput
                value={applicant.currentDistrict}
                onChange={(val) => handleUpdate('applicant', 'currentDistrict', val)}
              />
            </Field>
            <Field label="હાલનો તાલુકો / Current Taluka" optional>
              <GujaratiFontInput
                value={applicant.currentTaluka}
                onChange={(val) => handleUpdate('applicant', 'currentTaluka', val)}
              />
            </Field>
            <Field label="ગામ / શહેર / Current Village / City" optional>
              <GujaratiFontInput
                value={applicant.currentVillageCity}
                onChange={(val) => handleUpdate('applicant', 'currentVillageCity', val)}
              />
            </Field>
            */}
            <Field label="(૪) મોબાઈલ નંબર / Mobile Number" optional error={getError('applicant.mobile')}>
              <Input
                value={applicant.mobile}
                onFocus={() => onFocusField?.('page1.mobile')}
                onChange={(e) => handleUpdate('applicant', 'mobile', e.target.value)}
                placeholder="10-digit mobile number"
                status={getError('applicant.mobile') ? 'error' : undefined}
              />
            </Field>
            {/*
            <Field label="(૫) ઇ-મેઈલ / Email Address" optional error={getError('applicant.email')}>
              <Input
                value={applicant.email}
                onFocus={() => onFocusField?.('page1.email')}
                onChange={(e) => handleUpdate('applicant', 'email', e.target.value)}
                placeholder="name@example.com"
                status={getError('applicant.email') ? 'error' : undefined}
              />
            </Field>
            */}
          </div>
        </div>
      ),
    },
    {
      key: 'purpose',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Target} />
          3. Purpose of Income Certificate (દાખલો મેળવવાનો હેતુ)
        </span>
      ),
      children: (
        <div className="fbs-grid-2">
          <Field label="(૬) આવકનો દાખલો મેળવવાનો હેતુ / Purpose" optional>
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              value={purpose.type || undefined}
              onFocus={() => onFocusField?.('page1.purpose')}
              onChange={(val) => handleUpdate('purpose', 'type', val || '')}
              options={INCOME_CERTIFICATE_PURPOSE_OPTIONS}
              placeholder="Select purpose"
            />
          </Field>
          {purpose.type === 'અન્ય ઉપયોગ' && (
            <Field label="અન્ય હેતુની વિગત / Other Purpose Details" optional>
              <GujaratiFontInput
                value={purpose.otherDetails}
                onChange={(val) => handleUpdate('purpose', 'otherDetails', val)}
                placeholder="Specify other purpose"
              />
            </Field>
          )}
        </div>
      ),
    },
    {
      key: 'occupation',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Briefcase} />
          4. Occupation Details (નોકરી / ધંધા / વ્યવસાયની વિગત)
        </span>
      ),
      children: (
        <div>
          <div className="fbs-grid-2">
            <Field label="(૭) વ્યવસાયનો પ્રકાર / Occupation Type" optional>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={occ.type || undefined}
                onFocus={() => onFocusField?.('page1.occupation')}
                onChange={(val) => handleUpdate('occupation', 'type', val || '')}
                options={INCOME_CERTIFICATE_OCCUPATION_OPTIONS}
                placeholder="Select occupation"
              />
            </Field>
            <Field label="વ્યવસાયની વિગત / Occupation Details" optional>
              <GujaratiFontInput
                value={occ.details}
                onChange={(val) => handleUpdate('occupation', 'details', val)}
                placeholder="Details"
              />
            </Field>
          </div>

          {occ.type === 'નોકરી' && (
            <div className="fbs-grid-2">
              <Field label="(૭)(બ) પાન કાર્ડ નંબર / PAN Card Number" optional error={getError('occupation.jobPanNumber')}>
                <Input
                  value={occ.jobPanNumber}
                  onFocus={() => onFocusField?.('page1.jobPanNumber')}
                  onChange={(e) => handleUpdate('occupation', 'jobPanNumber', e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  maxLength={10}
                  status={getError('occupation.jobPanNumber') ? 'error' : undefined}
                />
              </Field>
              <Field label="નોકરીદાતાનું નામ / Employer Name" optional>
                <GujaratiFontInput
                  value={occ.employerName}
                  onChange={(val) => handleUpdate('occupation', 'employerName', val)}
                />
              </Field>
              <Field label="હોદ્દો / Designation" optional>
                <GujaratiFontInput
                  value={occ.designation}
                  onChange={(val) => handleUpdate('occupation', 'designation', val)}
                />
              </Field>
            </div>
          )}

          {(occ.type === 'ધંધો' || occ.type === 'વ્યવસાય') && (
            <div className="fbs-grid-2">
              <Field label="ધંધા/વ્યવસાય નોંધણી વિગત / Registration Details" optional>
                <GujaratiFontInput
                  value={occ.businessRegDetails}
                  onChange={(val) => handleUpdate('occupation', 'businessRegDetails', val)}
                  placeholder="Gumastadhara / MSME etc."
                />
              </Field>
              <Field label="GST નંબર / GST Number" optional>
                <Input
                  value={occ.gstNumber}
                  onChange={(e) => handleUpdate('occupation', 'gstNumber', e.target.value.toUpperCase())}
                  placeholder="Optional GSTIN"
                />
              </Field>
            </div>
          )}

          {occ.type === 'ખેતી' && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 12.5, color: '#334155' }}>
                  (૭)(અ) ખેતીની જમીનની વિગત (Agricultural Land Records)
                </span>
                <Button
                  size="small"
                  type="dashed"
                  icon={<Plus size={13} />}
                  onClick={() => handleUpdate('occupation', 'agriculturalLands', [...agriLands, createEmptyAgriLandRecord()])}
                >
                  Add Land Record
                </Button>
              </div>
              {agriLands.map((land, idx) => (
                <div
                  key={idx}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: 10,
                    marginBottom: 8,
                    background: '#f8fafc',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 12 }}>Land #{idx + 1}</span>
                    {agriLands.length > 1 && (
                      <Button
                        size="small"
                        danger
                        type="text"
                        icon={<Trash2 size={13} />}
                        onClick={() => handleUpdate('occupation', 'agriculturalLands', agriLands.filter((_, i) => i !== idx))}
                      />
                    )}
                  </div>
                  <div className="fbs-grid-2">
                    <Field label="જિલ્લો / District" optional>
                      <GujaratiFontInput value={land.district} onChange={(val) => handleAgriChange(idx, 'district', val)} />
                    </Field>
                    <Field label="તાલુકો / Taluka" optional>
                      <GujaratiFontInput value={land.taluka} onChange={(val) => handleAgriChange(idx, 'taluka', val)} />
                    </Field>
                    <Field label="ગામ / Village" optional>
                      <GujaratiFontInput value={land.village} onChange={(val) => handleAgriChange(idx, 'village', val)} />
                    </Field>
                    <Field label="ખાતા નંબર / Account No." optional>
                      <Input value={land.accountNumber} onChange={(e) => handleAgriChange(idx, 'accountNumber', e.target.value)} />
                    </Field>
                    <Field label="સરવે નંબર / Survey No." optional>
                      <Input value={land.surveyNumber} onChange={(e) => handleAgriChange(idx, 'surveyNumber', e.target.value)} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'family',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Users} />
          5. Family Annual Income Details (કુટુંબના સભ્યોની આવક)
          <Tag color="geekblue" style={{ marginLeft: 8, fontSize: 10 }}>
            {summaryInfo.totalMembers} Members
          </Tag>
        </span>
      ),
      children: (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              અરજદારની તથા તેના કુટુંબના તમામ સભ્યોની વાર્ષિક આવકની વિગત
            </span>
            <Button
              size="small"
              type="dashed"
              icon={<Plus size={13} />}
              onClick={() => handleFamilyChange([...members, createEmptyFamilyMember()])}
            >
              Add Family Member
            </Button>
          </div>
          {members.map((m, idx) => (
            <div
              key={idx}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 10,
                marginBottom: 8,
                background: '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontWeight: 600, fontSize: 12, color: '#475569' }}>Member #{idx + 1}</span>
                {members.length > 1 && (
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<Trash2 size={13} />}
                    onClick={() => handleFamilyChange(members.filter((_, i) => i !== idx))}
                  />
                )}
              </div>
              <div className="fbs-grid-2">
                <Field label="નામ / Name" optional>
                  <GujaratiFontInput
                    value={m.name}
                    onChange={(val) => updateFamilyRow(idx, 'name', val)}
                    placeholder="Full name"
                  />
                </Field>
                <Field label="સબંધ / Relationship" optional>
                  <GujaratiFontInput
                    value={m.relationship}
                    onChange={(val) => updateFamilyRow(idx, 'relationship', val)}
                    placeholder="e.g. પોતે / પિતા / માતા"
                  />
                </Field>
                <Field label="ઉંમર / Age" optional>
                  <Input
                    value={m.age}
                    onChange={(e) => updateFamilyRow(idx, 'age', e.target.value)}
                    placeholder="Age"
                  />
                </Field>
                <Field label="કુલ વાર્ષિક આવક (₹) / Annual Income" optional>
                  <Input
                    value={m.annualIncome}
                    onChange={(e) => updateFamilyRow(idx, 'annualIncome', e.target.value)}
                    placeholder="0"
                  />
                </Field>
              </div>
              <Field label="આવકનો સ્ત્રોત / Income Source" optional>
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  value={m.incomeSource || (Array.isArray(m.incomeSources) ? m.incomeSources[0] : undefined) || undefined}
                  onChange={(val) => updateFamilyRow(idx, 'incomeSource', val || '')}
                  options={FAMILY_INCOME_SOURCE_OPTIONS}
                  placeholder="Select income source"
                  style={{ width: '100%' }}
                />
              </Field>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'summary',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Calculator} />
          6. Family Income Summary (મુદ્દા-૯ & ૧૦)
        </span>
      ),
      children: (
        <div>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 10, borderRadius: 8 }}
            message="Auto-calculated from Section 5 family records. Manual overrides are flagged and can be reset anytime."
          />
          <div className="fbs-grid-2">
            {[
              { key: 'totalMembers', label: '(૯) કુટુંબના કુલ સભ્યોની સંખ્યા / Total Members' },
              { key: 'earningMembers', label: '(૯)(અ) કમાનાર સભ્યોની સંખ્યા / Earning Members' },
              { key: 'totalIncome', label: '(૧૦) કુટુંબની કુલ વાર્ષિક આવક (₹) / Total Income' },
              { key: 'applicantIncome', label: '(૧૦)(અ) અરજદારની પોતાની આવક (₹)' },
              { key: 'parentsIncome', label: '(૧૦)(બ) માતા-પિતાની આવક (₹)' },
              { key: 'otherMembersIncome', label: '(૧૦)(ક) અન્ય સભ્યોની આવક (₹)' },
            ].map((item) => {
              const isManual = Boolean(overrides[item.key]);
              return (
                <Field
                  key={item.key}
                  label={
                    <span>
                      {item.label}{' '}
                      {isManual && (
                        <Tag color="orange" style={{ fontSize: 10, marginLeft: 4 }}>
                          Manual
                        </Tag>
                      )}
                    </span>
                  }
                >
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Input
                      value={summaryInfo[item.key]}
                      onChange={(e) => setSummaryOverride(item.key, e.target.value)}
                    />
                    {isManual && (
                      <Button
                        size="small"
                        icon={<RotateCcw size={13} />}
                        onClick={() => resetSummaryField(item.key)}
                        title="Reset to automatic calculation"
                      />
                    )}
                  </div>
                </Field>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      key: 'electricity',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Zap} />
          7. Electricity Bill Details (વીજળી બિલની વિગત)
        </span>
      ),
      children: (
        <div className="fbs-grid-2">
          <Field label="(૧૧) વીજળી બિલનો ગ્રાહક નંબર / Consumer Number" optional>
            <Input
              value={elec.consumerNo}
              onFocus={() => onFocusField?.('page2.electricityConsumerNo')}
              onChange={(e) => handleUpdate('electricity', 'consumerNo', e.target.value)}
            />
          </Field>
          <Field label="(૧૧)(અ) ગ્રાહકનું નામ / Consumer Name" optional>
            <GujaratiFontInput
              value={elec.consumerName}
              onChange={(val) => handleUpdate('electricity', 'consumerName', val)}
            />
          </Field>
          <Field label="ગ્રાહકનું સરનામું / Consumer Address" optional>
            <GujaratiFontInput
              value={elec.consumerAddress}
              onChange={(val) => handleUpdate('electricity', 'consumerAddress', val)}
            />
          </Field>
          <Field label="(૧૧)(બ) છેલ્લું વીજળી બિલ રૂ. / Latest Bill Amount" optional>
            <Input
              value={elec.latestAmount}
              onFocus={() => onFocusField?.('page2.electricityLatestAmount')}
              onChange={(e) => handleUpdate('electricity', 'latestAmount', e.target.value)}
            />
          </Field>
        </div>
      ),
    },
    {
      key: 'declaration',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={FileCheck2} />
          8. Appendix 2 – Self Declaration (પરિશિષ્ટ-૨ સ્વ-ઘોષણા)
          <Tag color="green" style={{ marginLeft: 8, fontSize: 10 }}>
            Auto-synced
          </Tag>
        </span>
      ),
      children: (
        <div>
          <div className="fbs-grid-2">
            <Field label="રાજ્ય / State" optional>
              <GujaratiFontInput
                value={decl.state}
                onChange={(val) => handleUpdate('declaration', 'state', val)}
              />
            </Field>
            <Field label="અંકે રૂપિયા / Total Income in Words" optional>
              <GujaratiFontInput
                value={decl.totalIncomeWords || numberToGujaratiRupeesWords(summaryInfo.totalIncome)}
                onChange={(val) => handleUpdate('declaration', 'totalIncomeWords', val)}
              />
            </Field>
          </div>
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: 12,
              fontSize: 12.5,
              lineHeight: 1.65,
              color: '#1e293b',
            }}
          >
            આથી હું, નામ: <strong>{applicant.fullName || '________'}</strong>, ઉંમર:{' '}
            <strong>{applicant.age || '____'}</strong>, ધંધો:{' '}
            <strong>{occ.type || '____'}</strong>, રહે:{' '}
            <strong>{applicant.fullAddress || '________'}</strong>,{' '}
            {decl.state || 'ગુજરાત'} રાજ્યનાં રહેવાસી જાહેર કરું છું કે, મારા કુટુંબમાં કુલ{' '}
            <strong>{summaryInfo.totalMembers}</strong> સભ્યો છે. જે પૈકી કમાનારા સભ્યોની સંખ્યા{' '}
            <strong>{summaryInfo.earningMembers}</strong> છે અને અમારા કુટુંબની ગત નાણાંકીય વર્ષ:{' '}
            <strong>{prevFy}</strong> ની તમામ સ્ત્રોતોમાંથી થતી કુલ વાર્ષિક આવક રૂ.{' '}
            <strong>{formatIndianCurrency(summaryInfo.totalIncome) || '0/-'}</strong> અંકે રૂપિયા{' '}
            <strong>{summaryInfo.totalIncomeWords || '________'}</strong> છે.
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="fbs-form-pane">
      <div className="fbs-form-scroll">
        <Collapse
          activeKey={activeKeys}
          onChange={(keys) => setActiveKeys(Array.isArray(keys) ? keys : [keys])}
          bordered={false}
          items={items.map((item) => ({
            ...item,
            children: <div className="fbs-section-body">{item.children}</div>,
          }))}
          expandIconPosition="end"
        />
      </div>
    </div>
  );
}
