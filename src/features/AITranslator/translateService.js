import api from '../../services/api';

export const MAX_TRANSLATE_TEXT_LENGTH = 10000;

export const TRANSLATION_DIRECTIONS = [
  { value: 'auto-gu', label: 'Auto detect → Gujarati' },
  { value: 'auto-en', label: 'Auto detect → English' },
  { value: 'en-gu', label: 'English → Gujarati' },
  { value: 'gu-en', label: 'Gujarati → English' },
];

/**
 * Translate legal text between English and Gujarati via POST /api/translate.
 * Validates emptiness and max character limit before calling the backend.
 */
export async function translateLegalText({ text, sourceLang = 'auto', targetLang = 'en' }) {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) {
    throw new Error('Please enter some text to translate.');
  }
  if (text.length > MAX_TRANSLATE_TEXT_LENGTH) {
    throw new Error(
      `Please keep the text under ${MAX_TRANSLATE_TEXT_LENGTH.toLocaleString('en-IN')} characters.`
    );
  }

  try {
    const { data } = await api.post('/translate', {
      text,
      sourceLang,
      targetLang,
    });
    return {
      translation: data?.translation || '',
      model: data?.model && data.model !== 'none' ? data.model : '',
    };
  } catch (err) {
    const apiMessage = err?.response?.data?.error || err?.message || 'Translation failed.';
    throw new Error(apiMessage);
  }
}
