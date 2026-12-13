import { Collapse, Input, Select } from 'antd';
import { Field, GujaratiFontInput } from './FormPrimitives';

const EMPLOYMENT_CATEGORY_OPTIONS = [
  { value: 'constitutional', label: '(A) બંધારણીય હોદ્દાઓ (Constitutional Posts)' },
  { value: 'govt', label: '(B-1) સરકારી નોકરી (Government Service)' },
  { value: 'intl', label: '(B-2/3) આંતરરાષ્ટ્રીય સંગઠન / મૃત્યુ / અશક્તતા' },
  { value: 'psu_private', label: '(C) જાહેર સાહસ / ખાનગી સાહસ (PSU / Private)' },
  { value: 'armed_prof', label: '(D-E) સશસ્ત્ર દળો & વ્યવસાયી વર્ગ (Armed / Professional)' },
];

export default function EmploymentDetailsForm({ employment = {}, onUpdate }) {
  const activeCategories = Array.isArray(employment.activeCategories)
    ? employment.activeCategories
    : [];
  const items = [
    {
      key: 'constitutional',
      label: '(૯)(A) બંધારણીય હોદ્દાઓ (Constitutional Posts)',
      children: (
        <div className="fbs-grid-2">
          <Field label="૧. હોદ્દો / Post" optional>
            <GujaratiFontInput
              value={employment.constitutionalPost}
              onChange={(val) => onUpdate('employment', 'constitutionalPost', val)}
              placeholder="Post held (if any)"
            />
          </Field>
          <Field label="૨. હોદ્દો ધારણ કર્યા તારીખ / Date Held" optional>
            <Input
              value={employment.constitutionalPostDate}
              onChange={(e) => onUpdate('employment', 'constitutionalPostDate', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
        </div>
      ),
    },
    {
      key: 'govt',
      label: '(B) ૧. સરકારી નોકરી (Government Service)',
      children: (
        <div className="fbs-grid-2">
          <Field label="(૧) જન્મ તારીખ / Parent DOB" optional>
            <Input
              value={employment.govtDob}
              onChange={(e) => onUpdate('employment', 'govtDob', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
          <Field label="(૨) નોકરી અને કચેરી / Service & Office" optional>
            <GujaratiFontInput
              value={employment.govtOffice}
              onChange={(val) => onUpdate('employment', 'govtOffice', val)}
              placeholder="Central / State office"
            />
          </Field>
          <Field label="(૩) હોદ્દો / Designation" optional>
            <GujaratiFontInput
              value={employment.govtDesignation}
              onChange={(val) => onUpdate('employment', 'govtDesignation', val)}
              placeholder="Designation"
            />
          </Field>
          <Field label="(૪) પગાર ધોરણ / Pay Scale" optional>
            <Input
              value={employment.govtPayScale}
              onChange={(e) => onUpdate('employment', 'govtPayScale', e.target.value)}
              placeholder="Pay scale & classification"
            />
          </Field>
          <Field label="(૫) નિમણુંકની તારીખ / Joining Date" optional>
            <Input
              value={employment.govtJoiningDate}
              onChange={(e) => onUpdate('employment', 'govtJoiningDate', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
          <Field label="(૬) વર્ગ-૧ બઢતી તારીખ અને ઉંમર / Class-I Promotion" optional>
            <GujaratiFontInput
              value={employment.govtClass1Promotion}
              onChange={(val) => onUpdate('employment', 'govtClass1Promotion', val)}
              placeholder="Date & age (if applicable)"
            />
          </Field>
        </div>
      ),
    },
    {
      key: 'intl',
      label: '(B) ૨–૩. આંતરરાષ્ટ્રીય સંગઠન / મૃત્યુ / અશક્તતા',
      children: (
        <div className="fbs-grid-2">
          <Field label="સંગઠનનું નામ / International Org" optional>
            <GujaratiFontInput
              value={employment.intlOrgName}
              onChange={(val) => onUpdate('employment', 'intlOrgName', val)}
              placeholder="UNO / UNICEF / WHO"
            />
          </Field>
          <Field label="હોદ્દો / Designation" optional>
            <GujaratiFontInput
              value={employment.intlDesignation}
              onChange={(val) => onUpdate('employment', 'intlDesignation', val)}
            />
          </Field>
          <Field label="સમયગાળો થી / From Date" optional>
            <Input
              value={employment.intlFromDate}
              onChange={(e) => onUpdate('employment', 'intlFromDate', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
          <Field label="સમયગાળો સુધી / To Date" optional>
            <Input
              value={employment.intlToDate}
              onChange={(e) => onUpdate('employment', 'intlToDate', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
          <Field label="૩.(૧) કોનું મૃત્યુ થયું છે / Deceased Parent" optional>
            <GujaratiFontInput
              value={employment.deceasedParent}
              onChange={(val) => onUpdate('employment', 'deceasedParent', val)}
            />
          </Field>
          <Field label="મૃત્યુની તારીખ / Date of Death" optional>
            <Input
              value={employment.deathDate}
              onChange={(e) => onUpdate('employment', 'deathDate', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
          <Field label="૩.(૨) અશક્તતાથી દૂર કર્યાની તારીખ" optional>
            <Input
              value={employment.incapacitationRemovalDate}
              onChange={(e) => onUpdate('employment', 'incapacitationRemovalDate', e.target.value)}
              placeholder="DD/MM/YYYY"
            />
          </Field>
          <Field label="૩.(૩) કાયમી અશક્તતાની વિગતો" optional>
            <GujaratiFontInput
              value={employment.incapacitationDetails}
              onChange={(val) => onUpdate('employment', 'incapacitationDetails', val)}
            />
          </Field>
        </div>
      ),
    },
    {
      key: 'psu_private',
      label: '(C) જાહેર સાહસ / ખાનગી સાહસ (PSU / Private Sector)',
      children: (
        <div className="fbs-grid-2">
          <Field label="૧. જાહેર સાહસનું નામ / PSU Name" optional>
            <GujaratiFontInput
              value={employment.psuName}
              onChange={(val) => onUpdate('employment', 'psuName', val)}
            />
          </Field>
          <Field label="નિમણુંક તારીખ / Joining Date" optional>
            <Input
              value={employment.psuJoinDate}
              onChange={(e) => onUpdate('employment', 'psuJoinDate', e.target.value)}
            />
          </Field>
          <Field label="હોદ્દો / Designation" optional>
            <GujaratiFontInput
              value={employment.psuDesignation}
              onChange={(val) => onUpdate('employment', 'psuDesignation', val)}
            />
          </Field>
          <Field label="પગાર ધોરણ / Pay Scale" optional>
            <Input
              value={employment.psuPayScale}
              onChange={(e) => onUpdate('employment', 'psuPayScale', e.target.value)}
            />
          </Field>
          <Field label="કુલ વાર્ષિક પગાર / Annual Salary" optional>
            <Input
              value={employment.psuAnnualSalary}
              onChange={(e) => onUpdate('employment', 'psuAnnualSalary', e.target.value)}
            />
          </Field>
          <Field label="કુટુંબની કુલ વાર્ષિક આવક / Family Income" optional>
            <Input
              value={employment.psuFamilyIncome}
              onChange={(e) => onUpdate('employment', 'psuFamilyIncome', e.target.value)}
            />
          </Field>

          <Field label="૨. ખાનગી સાહસનું નામ / Private Co." optional>
            <GujaratiFontInput
              value={employment.privateName}
              onChange={(val) => onUpdate('employment', 'privateName', val)}
            />
          </Field>
          <Field label="નિમણુંક તારીખ / Joining Date" optional>
            <Input
              value={employment.privateJoinDate}
              onChange={(e) => onUpdate('employment', 'privateJoinDate', e.target.value)}
            />
          </Field>
          <Field label="હોદ્દો / Designation" optional>
            <GujaratiFontInput
              value={employment.privateDesignation}
              onChange={(val) => onUpdate('employment', 'privateDesignation', val)}
            />
          </Field>
          <Field label="પગાર ધોરણ / Pay Scale" optional>
            <Input
              value={employment.privatePayScale}
              onChange={(e) => onUpdate('employment', 'privatePayScale', e.target.value)}
            />
          </Field>
          <Field label="કુલ વાર્ષિક પગાર / Annual Salary" optional>
            <Input
              value={employment.privateAnnualSalary}
              onChange={(e) => onUpdate('employment', 'privateAnnualSalary', e.target.value)}
            />
          </Field>
          <Field label="કુટુંબની કુલ વાર્ષિક આવક / Family Income" optional>
            <Input
              value={employment.privateFamilyIncome}
              onChange={(e) => onUpdate('employment', 'privateFamilyIncome', e.target.value)}
            />
          </Field>
        </div>
      ),
    },
    {
      key: 'armed_prof',
      label: '(D–E) સશસ્ત્ર દળો & વ્યવસાયી વર્ગ (Armed Forces / Professional)',
      children: (
        <div className="fbs-grid-2">
          <Field label="(D)(૧) સશસ્ત્ર દળો હોદ્દો / Rank" optional>
            <GujaratiFontInput
              value={employment.armedRank}
              onChange={(val) => onUpdate('employment', 'armedRank', val)}
            />
          </Field>
          <Field label="(D)(૨) પગાર ધોરણ / Pay Scale" optional>
            <Input
              value={employment.armedPayScale}
              onChange={(e) => onUpdate('employment', 'armedPayScale', e.target.value)}
            />
          </Field>
          <Field label="(D)(૩) નિમણુંકની તારીખ / Joining Date" optional>
            <Input
              value={employment.armedJoinDate}
              onChange={(e) => onUpdate('employment', 'armedJoinDate', e.target.value)}
            />
          </Field>
          <Field label="(E)(૧) વેપાર / ધંધો / ઉદ્યોગ" optional>
            <GujaratiFontInput
              value={employment.tradeDetails}
              onChange={(val) => onUpdate('employment', 'tradeDetails', val)}
            />
          </Field>
          <Field label="(E)(૨) વ્યવસાય / Profession" optional>
            <GujaratiFontInput
              value={employment.professionDetails}
              onChange={(val) => onUpdate('employment', 'professionDetails', val)}
            />
          </Field>
        </div>
      ),
    },
  ];

  const visibleItems =
    activeCategories.length > 0
      ? items.filter((item) => activeCategories.includes(item.key))
      : [];

  return (
    <div>
      <Field label="લાગુ પડતી નોકરી / વ્યવસાયની કેટેગરી પસંદ કરો (Select Applicable Categories)" optional>
        <Select
          mode="multiple"
          allowClear
          style={{ width: '100%' }}
          placeholder="Select if parent/spouse holds any post/employment (optional)"
          value={activeCategories}
          onChange={(vals) => onUpdate('employment', 'activeCategories', vals)}
          options={EMPLOYMENT_CATEGORY_OPTIONS}
        />
      </Field>
      {visibleItems.length > 0 && (
        <Collapse size="small" ghost defaultActiveKey={activeCategories} items={visibleItems} />
      )}
    </div>
  );
}
