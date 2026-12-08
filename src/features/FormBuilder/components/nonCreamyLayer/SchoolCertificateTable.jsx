import { Button, Input } from 'antd';
import { Plus, Trash2, UserPlus } from 'lucide-react';
import { Field, GujaratiFontInput } from './FormPrimitives';
import { createEmptySchoolRecord } from '../../constants/nonCreamyLayerData';

export default function SchoolCertificateTable({
  school = {},
  applicant = {},
  onUpdateSchool,
  onRecordsChange,
}) {
  const records = Array.isArray(school.records) ? school.records : [];

  const updateRecord = (idx, key, val) => {
    const next = records.map((r, i) => (i === idx ? { ...r, [key]: val } : r));
    onRecordsChange(next);
  };

  const addFromApplicant = () => {
    const casteLabel = [applicant.religion, applicant.caste, applicant.subCaste]
      .filter(Boolean)
      .join(' / ');
    onRecordsChange([
      ...records,
      {
        ...createEmptySchoolRecord(),
        studentName: applicant.fullName || '',
        address: applicant.address || '',
        casteSubCaste: casteLabel,
      },
    ]);
  };

  return (
    <div>
      <div className="fbs-grid-2">
        <Field label="શાળાનું નામ તથા નંબર / School Name & No." optional>
          <GujaratiFontInput
            value={school.schoolName}
            onChange={(val) => onUpdateSchool('schoolName', val)}
          />
        </Field>
        <Field label="સ્થળ / Place" optional>
          <GujaratiFontInput
            value={school.schoolPlace}
            onChange={(val) => onUpdateSchool('schoolPlace', val)}
          />
        </Field>
        <Field label="તાલુકો / Taluka" optional>
          <GujaratiFontInput
            value={school.schoolTaluka}
            onChange={(val) => onUpdateSchool('schoolTaluka', val)}
          />
        </Field>
        <Field label="જિલ્લો / District" optional>
          <GujaratiFontInput
            value={school.schoolDistrict}
            onChange={(val) => onUpdateSchool('schoolDistrict', val)}
          />
        </Field>
        <Field label="શાળા પ્રમાણપત્ર તારીખ / Certificate Date" optional>
          <Input
            value={school.certificateDate}
            onChange={(e) => onUpdateSchool('certificateDate', e.target.value)}
            placeholder="DD/MM/YYYY"
          />
        </Field>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '10px 0 8px', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, fontSize: 12.5, color: '#334155' }}>
          વિદ્યાર્થીઓની યાદી (Students List — max 6 rows on Page 6)
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <Button size="small" icon={<UserPlus size={13} />} onClick={addFromApplicant}>
            Add Applicant
          </Button>
          <Button
            size="small"
            type="dashed"
            icon={<Plus size={13} />}
            onClick={() => onRecordsChange([...records, createEmptySchoolRecord()])}
          >
            Add Student
          </Button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {records.map((rec, idx) => (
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
                Student #{idx + 1}
              </span>
              {records.length > 1 && (
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<Trash2 size={13} />}
                  onClick={() => onRecordsChange(records.filter((_, i) => i !== idx))}
                />
              )}
            </div>
            <div className="fbs-grid-2">
              <Field label="વિદ્યાર્થીનું પૂરું નામ / Student Name" optional>
                <GujaratiFontInput
                  value={rec.studentName}
                  onChange={(val) => updateRecord(idx, 'studentName', val)}
                />
              </Field>
              <Field label="સરનામું / Address" optional>
                <GujaratiFontInput
                  value={rec.address}
                  onChange={(val) => updateRecord(idx, 'address', val)}
                />
              </Field>
              <Field label="જનરલ રજીસ્ટર નંબર / G.R. No." optional>
                <Input
                  value={rec.grNumber}
                  onChange={(e) => updateRecord(idx, 'grNumber', e.target.value)}
                />
              </Field>
              <Field label="જન્મ તારીખ / Date of Birth" optional>
                <Input
                  value={rec.dob}
                  onChange={(e) => updateRecord(idx, 'dob', e.target.value)}
                  placeholder="DD/MM/YYYY"
                />
              </Field>
              <Field label="જાતિ / પેટાજાતિ (શાળા રજી. મુજબ)" optional>
                <GujaratiFontInput
                  value={rec.casteSubCaste}
                  onChange={(val) => updateRecord(idx, 'casteSubCaste', val)}
                />
              </Field>
              <Field label="રીમાર્કસ / Remarks" optional>
                <GujaratiFontInput
                  value={rec.remarks}
                  onChange={(val) => updateRecord(idx, 'remarks', val)}
                />
              </Field>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
