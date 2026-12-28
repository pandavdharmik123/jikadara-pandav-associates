const TRANSLITERATION_LANGUAGES = [
  { LangCode: 'gu', Direction: 'ltr', GoogleFont: 'Noto Sans Gujarati', FallbackFont: 'sans-serif' },
  { LangCode: 'hi', Direction: 'ltr', GoogleFont: 'Noto Sans Devanagari', FallbackFont: 'sans-serif' },
  { LangCode: 'mr', Direction: 'ltr', GoogleFont: 'Noto Sans Devanagari', FallbackFont: 'sans-serif' },
  { LangCode: 'bn', Direction: 'ltr', GoogleFont: 'Noto Sans Bengali', FallbackFont: 'sans-serif' },
  { LangCode: 'ta', Direction: 'ltr', GoogleFont: 'Noto Sans Tamil', FallbackFont: 'sans-serif' },
  { LangCode: 'te', Direction: 'ltr', GoogleFont: 'Noto Sans Telugu', FallbackFont: 'sans-serif' },
  { LangCode: 'kn', Direction: 'ltr', GoogleFont: 'Noto Sans Kannada', FallbackFont: 'sans-serif' },
  { LangCode: 'ml', Direction: 'ltr', GoogleFont: 'Noto Sans Malayalam', FallbackFont: 'sans-serif' },
  { LangCode: 'pa', Direction: 'ltr', GoogleFont: 'Noto Sans Gurmukhi', FallbackFont: 'sans-serif' },
  { LangCode: 'or', Direction: 'ltr', GoogleFont: 'Noto Sans Oriya', FallbackFont: 'sans-serif' },
];

const CACHE_KEY = 'transliterationCache';
const ASCII_LATIN_REGEX = /[A-Za-z]/;
const ASCII_SEGMENT_SPLIT_REGEX = /([A-Za-z]+)/;
const ASCII_SEGMENT_TEST_REGEX = /^[A-Za-z]+$/;
const PUNCTUATION_REGEX = /[.,;:!?()[\]{}"'/\-–—]/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Removes cached transliteration entries whose punctuation was previously
 * stripped by Google Input Tools, or where non-Latin words (e.g. "ધાર્મિક,")
 * were cached with truncated suggestions. Runs on import before
 * @ai4bharat/indic-transliterate loads localStorage into memory.
 */
export function pruneStalePunctuationTransliterationCache(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return false;
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return false;

    const cache = JSON.parse(raw);
    if (!cache || typeof cache !== 'object') return false;

    let changed = false;
    for (const lang of Object.keys(cache)) {
      const dict = cache[lang];
      if (!dict || typeof dict !== 'object') continue;

      for (const word of Object.keys(dict)) {
        if (!PUNCTUATION_REGEX.test(word)) continue;

        const suggestions = dict[word]?.suggestions;
        const topSuggestion = Array.isArray(suggestions) ? suggestions[0] : null;
        const hasLatin = ASCII_LATIN_REGEX.test(word);

        const isBroken =
          typeof topSuggestion !== 'string' ||
          (!hasLatin && topSuggestion !== word) ||
          (hasLatin && !PUNCTUATION_REGEX.test(topSuggestion));

        if (isBroken) {
          delete dict[word];
          changed = true;
        }
      }
    }

    if (changed) {
      storage.setItem(CACHE_KEY, JSON.stringify(cache));
    }
    return changed;
  } catch {
    return false;
  }
}

/**
 * Transliterates a word while preserving punctuation and already-transliterated
 * text around ASCII segments.
 *
 * - Words without ASCII Latin letters (e.g. "ધાર્મિક,", "123,", ",") return []
 *   so @ai4bharat/indic-transliterate keeps the exact token (e.g. "ધાર્મિક,").
 * - Words with punctuation attached to ASCII letters (e.g. "dharmik,", "(dharmik)",
 *   "dharmik,patel") transliterate only the ASCII letters and re-attach all
 *   surrounding punctuation verbatim to every suggestion.
 */
export async function transliterateWordPreservingPunctuation(word, fetchLatinSuggestions) {
  if (!word || !word.trim()) return [];
  if (!ASCII_LATIN_REGEX.test(word)) return [];

  const parts = word.split(ASCII_SEGMENT_SPLIT_REGEX);
  const latinIndices = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (ASCII_SEGMENT_TEST_REGEX.test(parts[i])) {
      latinIndices.push(i);
    }
  }

  if (latinIndices.length === 0) return [];

  const fetchedResults = await Promise.all(
    latinIndices.map((idx) => fetchLatinSuggestions(parts[idx]))
  );

  const suggestionsByIndex = new Map();
  latinIndices.forEach((partIdx, resultIdx) => {
    const list = Array.isArray(fetchedResults[resultIdx]) ? fetchedResults[resultIdx] : [];
    suggestionsByIndex.set(partIdx, list);
  });

  const lastLatinIdx = latinIndices[latinIndices.length - 1];
  const prefix = parts
    .slice(0, lastLatinIdx)
    .map((part, idx) => {
      if (!suggestionsByIndex.has(idx)) return part;
      const list = suggestionsByIndex.get(idx);
      return list[0] || part;
    })
    .join('');

  const suffix = parts.slice(lastLatinIdx + 1).join('');
  const lastSuggestions = suggestionsByIndex.get(lastLatinIdx) || [];

  if (lastSuggestions.length === 0) {
    const hasPrefixTranslation = latinIndices.slice(0, -1).some(
      (idx) => (suggestionsByIndex.get(idx) || []).length > 0
    );
    return hasPrefixTranslation ? [`${prefix}${parts[lastLatinIdx]}${suffix}`] : [];
  }

  const seen = new Set();
  const combined = [];
  for (const suggestion of lastSuggestions) {
    const value = `${prefix}${suggestion}${suffix}`;
    if (!seen.has(value)) {
      seen.add(value);
      combined.push(value);
    }
  }
  return combined;
}

let bridgeInstalled = false;

/**
 * Intercept AI4Bharat transliteration requests (the upstream `xlit-api.ai4bharat.org`
 * host returns NXDOMAIN, and `backend.shoonya.ai4bharat.org` is telemetry) and
 * serve suggestions via Google Input Tools while preserving punctuation.
 */
export function installTransliterationFetchBridge() {
  if (typeof window === 'undefined' || bridgeInstalled) return;
  bridgeInstalled = true;

  const originalFetch = window.fetch;

  async function fetchGoogleSuggestions(segment, lang) {
    const googleUrl = `https://inputtools.google.com/request?text=${encodeURIComponent(segment)}&ime=transliteration_en_${lang}&num=5&cp=0&cs=0&ie=utf-8&oe=utf-8&app=jsapi`;
    const googleResponse = await originalFetch(googleUrl);
    const googleData = await googleResponse.json();
    if (googleData && googleData[0] === 'SUCCESS' && googleData[1] && googleData[1][0]) {
      return googleData[1][0][1] || [];
    }
    return [];
  }

  window.fetch = async function (input) {
    const url = typeof input === 'string' ? input : (input && input.url) ? input.url : '';

    if (url && url.includes('backend.shoonya.ai4bharat.org')) {
      return new Response(null, { status: 204 });
    }

    if (url && url.includes('xlit-api.ai4bharat.org')) {
      let parsedUrl;
      try {
        parsedUrl = new URL(url, window.location.origin);
      } catch {
        return jsonResponse({ result: [] });
      }

      if (parsedUrl.pathname.replace(/\/+$/, '') === '/languages') {
        return jsonResponse(TRANSLITERATION_LANGUAGES);
      }

      const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
      const tlIndex = pathParts.indexOf('tl');
      if (tlIndex !== -1 && pathParts.length > tlIndex + 2) {
        const lang = pathParts[tlIndex + 1];
        const word = decodeURIComponent(pathParts[tlIndex + 2]);

        if (word && word.trim()) {
          try {
            const suggestions = await transliterateWordPreservingPunctuation(
              word,
              (segment) => fetchGoogleSuggestions(segment, lang)
            );
            return jsonResponse({ result: suggestions });
          } catch {
            // Fall through to an empty suggestion list instead of surfacing a
            // network error to the user.
          }
        }
      }

      return jsonResponse({ result: [] });
    }

    return originalFetch.apply(this, arguments);
  };
}

pruneStalePunctuationTransliterationCache();
installTransliterationFetchBridge();
