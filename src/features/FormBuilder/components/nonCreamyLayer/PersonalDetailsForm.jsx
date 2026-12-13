import { Checkbox, Input } from 'antd';
import { Field, GujaratiFontInput } from './FormPrimitives';

export default function PersonalDetailsForm({ personal = {}, onUpdate }) {
  return (
    <div>
      <div className="fbs-grid-2">
        <Field label="(૨) જન્મ તારીખ / Date of Birth" optional>
          <Input
            value={personal.dob}
            onChange={(e) => onUpdate('personal', 'dob', e.target.value)}
            placeholder="DD/MM/YYYY"
          />
        </Field>

        <Field label="જન્મ સ્થળ / Birth Place" optional>
          <GujaratiFontInput
            value={personal.birthPlace}
            onChange={(val) => onUpdate('personal', 'birthPlace', val)}
            placeholder="Birth place"
          />
        </Field>

        <Field label="(૩)(ગ) ફોન / મોબાઈલ નં. / Phone" optional>
          <Input
            value={personal.phone}
            onChange={(e) => onUpdate('personal', 'phone', e.target.value)}
            placeholder="10-digit mobile number"
            maxLength={20}
          />
        </Field>

        {/*
        <Field label="(૮) પતિનું પૂરું નામ / Spouse's Full Name" optional>
          <GujaratiFontInput
            value={personal.spouseName}
            onChange={(val) => onUpdate('personal', 'spouseName', val)}
            placeholder="If applicable"
          />
        </Field>
        */}
      </div>

      <div style={{ marginBottom: 10 }}>
        <Checkbox
          checked={Boolean(personal.sameAsCurrentAddress)}
          onChange={(e) => onUpdate('personal', 'sameAsCurrentAddress', e.target.checked)}
        >
          કાયમી સરનામું હાલના સરનામા જેવું જ છે (Permanent address same as current address)
        </Checkbox>
      </div>

      {!personal.sameAsCurrentAddress && (
        <Field label="(૩)(ખ) કાયમી સરનામું / Permanent Address" optional>
          <GujaratiFontInput
            multiline
            rows={2}
            value={personal.permanentAddress}
            onChange={(val) => onUpdate('personal', 'permanentAddress', val)}
            placeholder="Permanent residential address"
          />
        </Field>
      )}
    </div>
  );
}
