import { useEffect, useRef } from 'react';
import { Input, Select } from 'antd';
import { Field, GujaratiFontInput } from './FormPrimitives';

export default function DeclarationForm({ declarations = {}, affidavit = {}, taluka = '', onUpdate }) {
  const syncedTalukaRef = useRef(false);
  useEffect(() => {
    if (syncedTalukaRef.current) return;
    if (!declarations.talatiMamlatdarTitle && taluka) {
      syncedTalukaRef.current = true;
      onUpdate('declarations', 'talatiMamlatdarTitle', taluka);
    }
  }, [taluka]);
  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8, color: '#334155' }}>
        પૃષ્ઠ-૫: તલાટી / મામલતદાર કચેરી વિગતો (Talati & Mamlatdar Verification)
      </div>
      <div className="fbs-grid-2">
        {/*
        <Field label="મેમો નંબર (૨૦__ પછી) / Memo Year Suffix" optional>
          <Input
            value={declarations.memoNumber}
            onChange={(e) => onUpdate('declarations', 'memoNumber', e.target.value)}
            placeholder="e.g. 25"
          />
        </Field>
        <Field label="મેમો તારીખ / Memo Date" optional>
          <Input
            value={declarations.memoDate}
            onChange={(e) => onUpdate('declarations', 'memoDate', e.target.value)}
            placeholder="DD/MM/YYYY"
          />
        </Field>
        */}
        <Field label="તલાટી અહેવાલ તારીખ" optional>
          <Input
            value={declarations.talatiReportDate}
            onChange={(e) => onUpdate('declarations', 'talatiReportDate', e.target.value)}
            placeholder="DD/MM/YYYY"
          />
        </Field>
        <Field label="મામલતદારશ્રી શહેર / Mamlatdar Title" optional>
          <GujaratiFontInput
            value={declarations.talatiMamlatdarTitle}
            onChange={(val) => onUpdate('declarations', 'talatiMamlatdarTitle', val)}
            placeholder="e.g. સુરત"
          />
        </Field>
      </div>

      <div style={{ fontWeight: 600, fontSize: 12.5, margin: '12px 0 8px', color: '#334155' }}>
        પૃષ્ઠ-૫ & ૭: અરજીનો જવાબ અને સોગંદનામું (Statement & Affidavit Details)
      </div>
      <div className="fbs-grid-2">
        <Field label="જવાબ / પંચનામું / સોગંદનામું કરનાર" optional>
          <Select
            value={affidavit.declarantRole || 'father'}
            onChange={(val) => onUpdate('affidavit', 'declarantRole', val)}
            options={[
              { value: 'father', label: "પિતા (Father's Name)" },
              { value: 'mother', label: "માતા (Mother's Name)" },
            ]}
          />
        </Field>
        <Field label="વાલીની ઉંમર" optional>
          <Input
            value={declarations.statementAge}
            onChange={(e) => onUpdate('declarations', 'statementAge', e.target.value)}
            placeholder="e.g. 48"
          />
        </Field>
        <Field label="મુળ વતન / Native Place" optional>
          <GujaratiFontInput
            value={declarations.nativePlace}
            onChange={(val) => onUpdate('declarations', 'nativePlace', val)}
          />
        </Field>
        <Field label="અભ્યાસક્રમ / હેતુ / Course or Purpose" optional>
          <GujaratiFontInput
            value={declarations.courseOrPurpose}
            onChange={(val) => onUpdate('declarations', 'courseOrPurpose', val)}
            placeholder="e.g. શૈક્ષણિક પ્રવેશ"
          />
        </Field>
        {/*
        <Field label="મિલકતનું સ્થળ (જવાબ) / Property Place" optional>
          <GujaratiFontInput
            value={declarations.statementPropertyPlace}
            onChange={(val) => onUpdate('declarations', 'statementPropertyPlace', val)}
          />
        </Field>
        <Field label="મિલકતની વિગત / Property Details" optional>
          <GujaratiFontInput
            value={declarations.statementPropertyDetails}
            onChange={(val) => onUpdate('declarations', 'statementPropertyDetails', val)}
          />
        </Field>
        <Field label="અન્ય સ્થાવર/જંગમ મિલકત / Other Assets" optional>
          <Select
            allowClear
            value={declarations.statementOtherAssetStatus || undefined}
            onChange={(val) => onUpdate('declarations', 'statementOtherAssetStatus', val || '')}
            options={[
              { value: 'ધરાવતો નથી', label: 'ધરાવતો નથી (Do not own)' },
              { value: 'ધરાવું છું', label: 'ધરાવું છું (Own)' },
            ]}
            placeholder="Select"
          />
        </Field>
        <Field label="મિલકત આવક (રૂ.) / Property Income" optional>
          <Input
            value={declarations.statementPropertyIncome}
            onChange={(e) => onUpdate('declarations', 'statementPropertyIncome', e.target.value)}
          />
        </Field>
        <Field label="સોગંદનામું મુદ્દા-૫ હોદ્દો (જો લાગુ પડતું હોય)" optional>
          <GujaratiFontInput
            value={affidavit.clause5Post}
            onChange={(val) => onUpdate('affidavit', 'clause5Post', val)}
            placeholder="Optional PSU/Bank post"
          />
        </Field>
        */}
      </div>
    </div>
  );
}
