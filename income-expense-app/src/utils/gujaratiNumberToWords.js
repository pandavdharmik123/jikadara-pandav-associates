export const guDigits = ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'];

const guWords0to99 = [
  'શૂન્ય', 'એક', 'બે', 'ત્રણ', 'ચાર', 'પાંચ', 'છ', 'સાત', 'આઠ', 'નવ',
  'દસ', 'અગિયાર', 'બાર', 'તેર', 'ચૌદ', 'પંદર', 'સોળ', 'સત્તર', 'અઢાર', 'ઓગણીસ',
  'વીસ', 'એકવીસ', 'બાવીસ', 'તેવીસ', 'ચોવીસ', 'પચીસ', 'છવીસ', 'સત્તાવીસ', 'અઠ્ઠાવીસ', 'ઓગણત્રીસ',
  'ત્રીસ', 'એકત્રીસ', 'બત્રીસ', 'તેત્રીસ', 'ચોત્રીસ', 'પાંત્રીસ', 'છત્રીસ', 'સાડત્રીસ', 'આડત્રીસ', 'ઓગણચાલીસ',
  'ચાલીસ', 'એકતાલીસ', 'બેતાલીસ', 'તેતાલીસ', 'ચુંમાલીસ', 'પિસ્તાલીસ', 'છેતાલીસ', 'સુડતાલીસ', 'અડતાલીસ', 'ઓગણપચાસ',
  'પચાસ', 'એકાવન', 'બાવન', 'ત્રેપન', 'ચોપન', 'પંચાવન', 'છપ્પન', 'સત્તાવન', 'અઠ્ઠાવન', 'ઓગણસાઈઠ',
  'સાઈઠ', 'એકસઠ', 'બાસઠ', 'ત્રેસઠ', 'ચોસઠ', 'પાંસઠ', 'છાસઠ', 'સડસઠ', 'અડસઠ', 'અગણોસિત્તેર',
  'સિત્તેર', 'એકોતેર', 'બોતેર', 'તોતેર', 'ચોંતેર', 'પંચોતેર', 'છોતેર', 'સીંતોતેર', 'ઈઠોતેર', 'ઓગણાએંસી',
  'એંસી', 'એક્યાસી', 'બ્યાસી', 'ત્યાસી', 'ચોર્યાસી', 'પંચાસી', 'છ્યાસી', 'સિત્યાસી', 'ઇઠ્યાસી', 'નેવ્યાસી',
  'નેવું', 'એકાણું', 'બાણું', 'ત્રાણું', 'ચોરાણું', 'પંચાણું', 'છન્નું', 'સત્તાણું', 'અઠ્ઠાણું', 'નવ્વાણું',
];

export const guHundreds = ['', 'એકસો', 'બસો', 'ત્રણસો', 'ચારસો', 'પાંચસો', 'છસો', 'સાતસો', 'આઠસો', 'નવસો'];
export const guScalesIndianDefault = ['', 'હજાર', 'લાખ', 'કરોડ', 'અરબ', 'ખરબ', 'નીલ', 'પદ્મ', 'શંખ', 'મહાશંખ'];
export const guScalesIntl = ['', 'હજાર', 'મિલિયન', 'બિલિયન', 'ટ્રિલિયન', 'ક્વોડ્રિલિયન', 'ક્વિન્ટિલિયન', 'સેક્સટિલિયન'];

export { guWords0to99 };

export function normalizeToDigits(str) {
  if (!str) return '';
  return String(str).replace(/[૦-૯]/g, (d) => {
    const idx = guDigits.indexOf(d);
    return idx !== -1 ? idx : d;
  });
}

export function toGujaratiDigits(str) {
  if (!str) return '';
  return String(str).replace(/[0-9]/g, (d) => guDigits[parseInt(d, 10)]);
}

export function formatIndianNumber(str) {
  if (!str) return '';
  const last3 = str.slice(-3);
  let other = str.slice(0, -3);
  if (other !== '') {
    other = other.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',';
  }
  return other + last3;
}

export function formatIndianCurrency(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const normalized = normalizeToDigits(raw);
  const digitsOnly = normalized.replace(/[,/\-\s₹]/g, '');
  if (!/^\d+$/.test(digitsOnly)) return raw;
  const cleaned = digitsOnly.replace(/^0+(?=\d)/, '');
  return `${formatIndianNumber(cleaned)}/-`;
}

export function numberToWordsGujaratiIndian(numStr, arabScale = 'arab') {
  if (!numStr) return '';
  if (numStr === '0') return guWords0to99[0];

  let n = numStr;
  const chunks = [];

  const last3 = n.slice(-3);
  chunks.push(last3);
  n = n.slice(0, -3);

  while (n.length > 0) {
    const next2 = n.slice(-2);
    chunks.push(next2);
    n = n.slice(0, -2);
  }

  const scales = [...guScalesIndianDefault];
  if (arabScale === 'abaj') {
    scales[4] = 'અબજ';
  }

  const words = [];

  for (let i = chunks.length - 1; i >= 0; i -= 1) {
    const chunk = parseInt(chunks[i], 10);
    if (chunk === 0) continue;

    const chunkWords = [];
    if (i === 0) {
      const h = Math.floor(chunk / 100);
      const rem = chunk % 100;
      if (h > 0) chunkWords.push(guHundreds[h]);
      if (rem > 0) {
        chunkWords.push(guWords0to99[rem]);
      }
    } else {
      chunkWords.push(guWords0to99[chunk]);
      const scale = scales[i] || (arabScale === 'abaj' ? 'અબજ' : 'કરોડ');
      chunkWords.push(scale);
    }

    words.push(chunkWords.join(' '));
  }

  return words.join(' ');
}

export function numberToGujaratiRupeesWords(value) {
  const normalized = normalizeToDigits(String(value ?? '')).replace(/[^0-9]/g, '');
  if (!normalized) return '';
  const cleaned = normalized.replace(/^0+(?=\d)/, '');
  const words = numberToWordsGujaratiIndian(cleaned);
  return words ? `${words} પુરા` : '';
}
