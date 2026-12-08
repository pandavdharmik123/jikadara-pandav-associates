import { Input } from 'antd';
import { Field, GujaratiFontInput } from './FormPrimitives';

export default function PropertyDetailsForm({ property = {}, onUpdate }) {
  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8, color: '#334155' }}>
        F-1 ખેતી લાયક જમીન (Agricultural Land)
      </div>
      <div className="fbs-grid-2">
        <Field label="(૧) ગામનું નામ / Village Name" optional>
          <GujaratiFontInput
            value={property.agriVillage}
            onChange={(val) => onUpdate('property', 'agriVillage', val)}
          />
        </Field>
        <Field label="(૨) જમીનનું ક્ષેત્રફળ (ચો.મી.) / Area" optional>
          <Input
            value={property.agriArea}
            onChange={(e) => onUpdate('property', 'agriArea', e.target.value)}
          />
        </Field>
        <Field label="(૩)(ક) સિંચિત વિસ્તાર (ચો.મી.) / Irrigated" optional>
          <Input
            value={property.agriIrrigatedArea}
            onChange={(e) => onUpdate('property', 'agriIrrigatedArea', e.target.value)}
          />
        </Field>
        <Field label="(ખ) બીન સિંચિત વિસ્તાર (ચો.મી.) / Unirrigated" optional>
          <Input
            value={property.unirrigatedArea}
            onChange={(e) => onUpdate('property', 'unirrigatedArea', e.target.value)}
          />
        </Field>
        <Field label="સિંચિત જમીનનો પ્રકાર (૧)" optional>
          <GujaratiFontInput
            value={property.irrigatedType1}
            onChange={(val) => onUpdate('property', 'irrigatedType1', val)}
          />
        </Field>
        <Field label="બીન સિંચિત જમીનનો પ્રકાર (૧)" optional>
          <GujaratiFontInput
            value={property.unirrigatedType1}
            onChange={(val) => onUpdate('property', 'unirrigatedType1', val)}
          />
        </Field>
      </div>

      <div style={{ fontWeight: 600, fontSize: 12.5, margin: '12px 0 8px', color: '#334155' }}>
        F-2 વૃક્ષ બગીચા (Plantation)
      </div>
      <div className="fbs-grid-2">
        <Field label="૧. કોફી-ચા-રબર વિગત" optional>
          <GujaratiFontInput
            value={property.plantationCoffee}
            onChange={(val) => onUpdate('property', 'plantationCoffee', val)}
          />
        </Field>
        <Field label="સ્થળ / વિસ્તાર (કોફી-ચા-રબર)" optional>
          <GujaratiFontInput
            value={property.plantationCoffeePlace}
            onChange={(val) => onUpdate('property', 'plantationCoffeePlace', val)}
          />
        </Field>
        <Field label="૨. ફળોના બગીચા વિગત" optional>
          <GujaratiFontInput
            value={property.plantationFruit}
            onChange={(val) => onUpdate('property', 'plantationFruit', val)}
          />
        </Field>
        <Field label="સ્થળ / વિસ્તાર (ફળોના બગીચા)" optional>
          <GujaratiFontInput
            value={property.plantationFruitPlace}
            onChange={(val) => onUpdate('property', 'plantationFruitPlace', val)}
          />
        </Field>
      </div>

      <div style={{ fontWeight: 600, fontSize: 12.5, margin: '12px 0 8px', color: '#334155' }}>
        F-3 શહેરી વિસ્તારમાં ખાલી જમીન / મકાનો (Urban Vacant Land / Buildings)
      </div>
      <div className="fbs-grid-2">
        <Field label="(૧) મિલકતનું સ્થળ / Place" optional>
          <GujaratiFontInput
            value={property.urbanPlace}
            onChange={(val) => onUpdate('property', 'urbanPlace', val)}
          />
        </Field>
        <Field label="(૨) મિલકતની વિગતો / Details" optional>
          <GujaratiFontInput
            value={property.urbanDetails}
            onChange={(val) => onUpdate('property', 'urbanDetails', val)}
          />
        </Field>
        <Field label="(૩) કયા ઉપયોગમાં લેવામાં આવે છે / Use" optional>
          <GujaratiFontInput
            value={property.urbanUse}
            onChange={(val) => onUpdate('property', 'urbanUse', val)}
          />
        </Field>
      </div>
    </div>
  );
}
