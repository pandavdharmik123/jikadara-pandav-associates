import { Alert, Input } from 'antd';
import { Field, GujaratiFontInput } from './FormPrimitives';

/**
 * Single Source of Truth for all repeated Non-Creamy Layer fields.
 * Values entered here populate Pages 1, 3, 4, 5, 6, 7, and 8 automatically.
 */
export default function CommonApplicantDetails({
  applicant = {},
  application = {},
  income = {},
  onUpdate,
  getError,
}) {
  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12, borderRadius: 8 }}
        message="Enter once — auto-fills across all 8 pages (Application, Undertaking, Talati Report, Statement, Panchanamu, and Affidavit)."
      />

      <div className="fbs-grid-2">
        <Field label="અરજદારનું પૂરું નામ / Applicant Full Name" required error={getError('applicant.fullName')}>
          <GujaratiFontInput
            value={applicant.fullName}
            onChange={(val) => onUpdate('applicant', 'fullName', val)}
            placeholder="Applicant full name"
            status={getError('applicant.fullName') ? 'error' : undefined}
          />
        </Field>

        <Field label="નાણાકીય વર્ષ / Financial Year" required error={getError('application.financialYear')}>
          <Input
            value={application.financialYear}
            onChange={(e) => onUpdate('application', 'financialYear', e.target.value)}
            placeholder="e.g. 2025-26"
            status={getError('application.financialYear') ? 'error' : undefined}
          />
        </Field>

        <Field label="પિતાનું પૂરું નામ / Father's Full Name" required error={getError('applicant.fatherName')}>
          <GujaratiFontInput
            value={applicant.fatherName}
            onChange={(val) => onUpdate('applicant', 'fatherName', val)}
            placeholder="Father's full name"
            status={getError('applicant.fatherName') ? 'error' : undefined}
          />
        </Field>

        <Field label="માતાનું પૂરું નામ / Mother's Full Name" required error={getError('applicant.motherName')}>
          <GujaratiFontInput
            value={applicant.motherName}
            onChange={(val) => onUpdate('applicant', 'motherName', val)}
            placeholder="Mother's full name"
            status={getError('applicant.motherName') ? 'error' : undefined}
          />
        </Field>
      </div>

      <Field label="રહેઠાણનું પૂરું સરનામું / Residential Address" required error={getError('applicant.address')}>
        <GujaratiFontInput
          multiline
          rows={2}
          value={applicant.address}
          onChange={(val) => onUpdate('applicant', 'address', val)}
          placeholder="Complete residential address"
          status={getError('applicant.address') ? 'error' : undefined}
        />
      </Field>

      <div className="fbs-grid-2">
        <Field label="કુટુંબની કુલ વાર્ષિક આવક (₹) / Annual Family Income" required error={getError('income.annualFamilyIncome')}>
          <Input
            value={income.annualFamilyIncome}
            onChange={(e) => onUpdate('income', 'annualFamilyIncome', e.target.value)}
            placeholder="e.g. 4,50,000"
            status={getError('income.annualFamilyIncome') ? 'error' : undefined}
          />
        </Field>

        <Field label="અંકે રૂપિયા / Annual Income in Words" optional>
          <GujaratiFontInput
            value={income.annualFamilyIncomeWords}
            onChange={(val) => onUpdate('income', 'annualFamilyIncomeWords', val)}
            placeholder="e.g. ચાર લાખ પચાસ હજાર પૂરા"
          />
        </Field>

        <Field label="તાલુકો / Taluka" optional>
          <GujaratiFontInput
            value={application.taluka}
            onChange={(val) => onUpdate('application', 'taluka', val)}
            placeholder="e.g. સુરત સીટી"
          />
        </Field>

        <Field label="જિલ્લો / District" optional>
          <GujaratiFontInput
            value={application.district}
            onChange={(val) => onUpdate('application', 'district', val)}
            placeholder="e.g. સુરત"
          />
        </Field>

        <Field label="ધર્મ / Religion" optional>
          <GujaratiFontInput
            value={applicant.religion}
            onChange={(val) => onUpdate('applicant', 'religion', val)}
            placeholder="e.g. હિન્દુ"
          />
        </Field>

        <Field label="જાતિ / Caste" optional>
          <GujaratiFontInput
            value={applicant.caste}
            onChange={(val) => onUpdate('applicant', 'caste', val)}
            placeholder="Caste"
          />
        </Field>

        <Field label="પેટાજાતિ / Sub-Caste" optional>
          <GujaratiFontInput
            value={applicant.subCaste}
            onChange={(val) => onUpdate('applicant', 'subCaste', val)}
            placeholder="Sub-caste"
          />
        </Field>

        <Field label="વ્યવસાય / Occupation" optional>
          <GujaratiFontInput
            value={applicant.occupation}
            onChange={(val) => onUpdate('applicant', 'occupation', val)}
            placeholder="e.g. ખેતી / નોકરી / વેપાર"
          />
        </Field>

        <Field label="સ્થળ / Place" optional>
          <GujaratiFontInput
            value={application.place}
            onChange={(val) => onUpdate('application', 'place', val)}
            placeholder="e.g. સુરત"
          />
        </Field>

        <Field label="તારીખ / Date" optional>
          <Input
            value={application.date}
            onChange={(e) => onUpdate('application', 'date', e.target.value)}
            placeholder="DD/MM/YYYY"
          />
        </Field>
      </div>
    </div>
  );
}
