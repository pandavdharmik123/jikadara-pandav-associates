import { Alert, Input, Select } from 'antd';
import { Field, GujaratiFontInput } from './FormPrimitives';

const INCOME_ROW_LABELS = [
  { key: 'salary', label: '૧. પગારની આવક (Salary)' },
  { key: 'business', label: '૨. વેપાર / ધંધાની આવક (Business)' },
  { key: 'profession', label: '૩. વ્યવસાયની આવક (Profession)' },
  { key: 'agriculture', label: '૪. ખેતીની આવક (Agriculture)' },
  { key: 'wealthIncome', label: '૫. સંપત્તિ આવક (Wealth Tax Act)' },
  { key: 'otherIncome', label: '૬. અન્ય સાધનોની આવક (Other)' },
  { key: 'totalIncome', label: '૭. કુલ આવક (Total Income)' },
  { key: 'eligibleIncome', label: '૮. પ્રમાણપત્ર મેળવવા પાત્ર આવક' },
];

export default function IncomeDetailsForm({
  income = {},
  affidavit = {},
  onUpdate,
  onBreakdownChange,
}) {
  const breakdown = Array.isArray(affidavit.yearlyBreakdown) ? affidavit.yearlyBreakdown : [];

  return (
    <div>
      <div className="fbs-grid-2">
        <Field label="(G)(૨) કરદાતા છે? / Tax Payer?" optional>
          <Select
            allowClear
            value={income.isTaxPayer || undefined}
            onChange={(val) => onUpdate('income', 'isTaxPayer', val || '')}
            options={[
              { value: 'હા', label: 'હા (Yes)' },
              { value: 'ના', label: 'ના (No)' },
            ]}
            placeholder="Select"
          />
        </Field>

        <Field label="(G)(૩) સંપત્તિવેરા મુક્તિ કરતા વધુ સંપત્તિ?" optional>
          <Select
            allowClear
            value={income.aboveWealthTaxLimit || undefined}
            onChange={(val) => onUpdate('income', 'aboveWealthTaxLimit', val || '')}
            options={[
              { value: 'ના', label: 'ના (No)' },
              { value: 'હા', label: 'હા (Yes)' },
            ]}
            placeholder="Select"
          />
        </Field>
      </div>

      <Field label="(H) અન્ય જરૂરી વિગતો / Other Necessary Information" optional>
        <GujaratiFontInput
          multiline
          rows={2}
          value={income.otherInfo}
          onChange={(val) => onUpdate('income', 'otherInfo', val)}
          placeholder="Any other necessary details"
        />
      </Field>

      <Field label="પૃષ્ઠ-૮ મુજબ સંપત્તિની કિંમત (રૂ.) / Wealth Value (Clause 12 Row 5)" optional>
        <Input
          value={affidavit.wealthAssetValue}
          onChange={(e) => onUpdate('affidavit', 'wealthAssetValue', e.target.value)}
          placeholder="e.g. NIL or 0"
        />
      </Field>

      <div style={{ fontWeight: 600, fontSize: 12.5, margin: '12px 0 6px', color: '#334155' }}>
        પૃષ્ઠ-૮: છેલ્લા ત્રણ નાણાંકિય વર્ષની કુલ આવક (3-Year Income Breakdown)
      </div>
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 10, borderRadius: 8 }}
        message="Each financial year column is independently editable."
      />

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              <th style={{ textAlign: 'left', padding: '6px 8px', border: '1px solid #e2e8f0', minWidth: 160 }}>
                વિગત / Category
              </th>
              {[0, 1, 2].map((idx) => (
                <th key={idx} style={{ padding: '4px 6px', border: '1px solid #e2e8f0', minWidth: 105 }}>
                  <Input
                    size="small"
                    value={breakdown[idx]?.yearLabel || ''}
                    onChange={(e) => onBreakdownChange(idx, 'yearLabel', e.target.value)}
                    placeholder={`FY ${idx + 1}`}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {INCOME_ROW_LABELS.map((row) => (
              <tr key={row.key}>
                <td style={{ padding: '5px 8px', border: '1px solid #e2e8f0', fontWeight: row.key === 'totalIncome' ? 600 : 400 }}>
                  {row.label}
                </td>
                {[0, 1, 2].map((idx) => (
                  <td key={idx} style={{ padding: '4px 6px', border: '1px solid #e2e8f0' }}>
                    <Input
                      size="small"
                      value={breakdown[idx]?.[row.key] || ''}
                      onChange={(e) => onBreakdownChange(idx, row.key, e.target.value)}
                      placeholder="0"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
