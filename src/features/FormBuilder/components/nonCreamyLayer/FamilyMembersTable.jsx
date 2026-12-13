import { useEffect, useRef } from 'react';
import { Button, Input } from 'antd';
import { Plus, Trash2, Users } from 'lucide-react';
import { Field, GujaratiFontInput } from './FormPrimitives';
import { createEmptyFamilyMember } from '../../constants/nonCreamyLayerData';

export default function FamilyMembersTable({
  panchanamu = {},
  applicant = {},
  onUpdatePanchanamu,
  onPanchChange,
  onFamilyChange,
}) {
  const p1 = panchanamu.panch1 || {};
  const p2 = panchanamu.panch2 || {};
  const members = Array.isArray(panchanamu.familyMembers) ? panchanamu.familyMembers : [];
  const autoFilledRef = useRef(false);

  const fillParents = () => {
    const next = [...members];
    next[0] = {
      name: applicant.fatherName || next[0]?.name || '',
      age: next[0]?.age || '',
      relation: 'પિતા',
      occupation: applicant.occupation || next[0]?.occupation || '',
    };
    next[1] = {
      name: applicant.motherName || next[1]?.name || '',
      age: next[1]?.age || '',
      relation: 'માતા',
      occupation: next[1]?.occupation || 'ઘરકામ',
    };
    onFamilyChange(next);
  };

  useEffect(() => {
    if (autoFilledRef.current) return;
    const hasParentInput = Boolean(applicant.fatherName || applicant.motherName);
    const isRowEmpty = (m) => !m || (!m.name && !m.age && !m.relation && !m.occupation);
    if (hasParentInput && isRowEmpty(members[0]) && isRowEmpty(members[1])) {
      autoFilledRef.current = true;
      fillParents();
    }
  }, [applicant.fatherName, applicant.motherName]);

  const updateMember = (idx, key, val) => {
    const next = members.map((m, i) => (i === idx ? { ...m, [key]: val } : m));
    onFamilyChange(next);
  };

  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8, color: '#334155' }}>
        પંચ (૧) ની વિગતો (Witness 1)
      </div>
      <div className="fbs-grid-2">
        <Field label="પંચ (૧) નું પૂરું નામ" optional>
          <GujaratiFontInput value={p1.name} onChange={(val) => onPanchChange('panch1', 'name', val)} />
        </Field>
        <Field label="ઉંમર" optional>
          <Input value={p1.age} onChange={(e) => onPanchChange('panch1', 'age', e.target.value)} />
        </Field>
        <Field label="ધંધો" optional>
          <GujaratiFontInput value={p1.occupation} onChange={(val) => onPanchChange('panch1', 'occupation', val)} />
        </Field>
        <Field label="રહેવાસી" optional>
          <GujaratiFontInput value={p1.address} onChange={(val) => onPanchChange('panch1', 'address', val)} />
        </Field>
      </div>

      <div style={{ fontWeight: 600, fontSize: 12.5, margin: '10px 0 8px', color: '#334155' }}>
        પંચ (૨) ની વિગતો (Witness 2)
      </div>
      <div className="fbs-grid-2">
        <Field label="પંચ (૨) નું પૂરું નામ" optional>
          <GujaratiFontInput value={p2.name} onChange={(val) => onPanchChange('panch2', 'name', val)} />
        </Field>
        <Field label="ઉંમર" optional>
          <Input value={p2.age} onChange={(e) => onPanchChange('panch2', 'age', e.target.value)} />
        </Field>
        <Field label="ધંધો" optional>
          <GujaratiFontInput value={p2.occupation} onChange={(val) => onPanchChange('panch2', 'occupation', val)} />
        </Field>
        <Field label="રહેવાસી" optional>
          <GujaratiFontInput value={p2.address} onChange={(val) => onPanchChange('panch2', 'address', val)} />
        </Field>
      </div>

      <Field label="આ સ્થળે છેલ્લા કેટલા વર્ષથી રહે છે / Years Living" optional>
        <Input
          value={panchanamu.yearsLiving}
          onChange={(e) => onUpdatePanchanamu('yearsLiving', e.target.value)}
          placeholder="e.g. 25"
        />
      </Field>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '12px 0 8px', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, fontSize: 12.5, color: '#334155' }}>
          માતા-પિતા / કુટુંબની વિગતો (Family Members)
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <Button size="small" icon={<Users size={13} />} onClick={fillParents}>
            Fill Father & Mother
          </Button>
          <Button
            size="small"
            type="dashed"
            icon={<Plus size={13} />}
            onClick={() => onFamilyChange([...members, createEmptyFamilyMember()])}
          >
            Add Member
          </Button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {members.map((member, idx) => (
          <div
            key={idx}
            style={{
              padding: 10,
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              background: '#f8fafc',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>
                Member #{idx + 1}
              </span>
              {members.length > 1 && (
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<Trash2 size={13} />}
                  onClick={() => onFamilyChange(members.filter((_, i) => i !== idx))}
                />
              )}
            </div>
            <div className="fbs-grid-2">
              <Field label="નામ / Full Name" optional>
                <GujaratiFontInput
                  value={member.name}
                  onChange={(val) => updateMember(idx, 'name', val)}
                />
              </Field>
              <Field label="ઉંમર / Age" optional>
                <Input
                  value={member.age}
                  onChange={(e) => updateMember(idx, 'age', e.target.value)}
                />
              </Field>
              <Field label="સબંધ / Relation" optional>
                <GujaratiFontInput
                  value={member.relation}
                  onChange={(val) => updateMember(idx, 'relation', val)}
                  placeholder="પિતા / માતા"
                />
              </Field>
              <Field label="ધંધો / વ્યવસાય / Occupation" optional>
                <GujaratiFontInput
                  value={member.occupation}
                  onChange={(val) => updateMember(idx, 'occupation', val)}
                />
              </Field>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
