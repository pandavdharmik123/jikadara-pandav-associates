import { Input } from 'antd';
import { IndicTransliterate } from '@ai4bharat/indic-transliterate';
import { convertUnicodeToGhanshyamLegacy } from '../../../utils/ghanshyamLegacy';
import { ensureUnicode } from '../../PedhinamuBuilder/utils/unicodeUtils';
import { useFormBuilderInputMode } from '../inputModeContext';

const HAS_GUJARATI_UNICODE = /[\u0A80-\u0AFF]/;
const UNICODE_FONT = "'Anek Gujarati', 'Noto Sans Gujarati', system-ui, sans-serif";

const looksLikeLegacyKeystrokes = (text) => {
  if (!text || typeof text !== 'string') return false;
  if (!/[A-Za-z]/.test(text)) return false;
  if (/[\[\](){}|\\<>~&²Ä±Æ¦§¤µ¿…]/.test(text)) return true;
  const tokens = text.match(/[A-Za-z]+/g) || [];
  return tokens.some((t) => /[A-Z]/.test(t.slice(1)));
};

/**
 * Text input for Gujarati Form Builder fields.
 * Supports both legacy Nilkanth / Ghanshyam keystrokes ('ghanshyam' mode)
 * and phonetic Gujarati Unicode suggestions via IndicTransliterate ('unicode' mode).
 */
export default function GujaratiFontInput({
  font = 'ghanshyam',
  value = '',
  onChange,
  onBlur,
  multiline = false,
  rows = 2,
  maxLength,
  placeholder,
  status,
  className = '',
  style = {},
  ...rest
}) {
  const inputMode = useFormBuilderInputMode();
  const isUnicodeMode = inputMode === 'unicode';
  const family = isUnicodeMode
    ? UNICODE_FONT
    : font === 'nilkanth'
      ? "'Nilkanth', sans-serif"
      : "'Ghanshyam', sans-serif";

  let displayValue = value ?? '';
  if (isUnicodeMode) {
    if (
      displayValue &&
      !HAS_GUJARATI_UNICODE.test(String(displayValue)) &&
      looksLikeLegacyKeystrokes(String(displayValue))
    ) {
      displayValue = ensureUnicode(String(displayValue));
    }
  } else if (displayValue && HAS_GUJARATI_UNICODE.test(String(displayValue))) {
    displayValue = convertUnicodeToGhanshyamLegacy(String(displayValue));
  }

  const handleChange = (event) => {
    let next = event.target.value;
    if (!isUnicodeMode && HAS_GUJARATI_UNICODE.test(next)) {
      next = convertUnicodeToGhanshyamLegacy(next);
    }
    if (maxLength && next.length > maxLength) next = next.slice(0, maxLength);
    onChange?.(next);
  };

  const inputStyle = {
    fontFamily: family,
    fontSize: '15px',
    lineHeight: 1.55,
    letterSpacing: '0.2px',
    ...style,
  };

  if (isUnicodeMode) {
    const mergedStyle = {
      width: '100%',
      padding: '4px 11px',
      minHeight: multiline ? undefined : 32,
      borderRadius: 6,
      border: status === 'error' ? '1px solid #ff4d4f' : '1px solid #d9d9d9',
      backgroundColor: '#ffffff',
      color: '#0f172a',
      boxSizing: 'border-box',
      outline: 'none',
      transition: 'all 0.2s',
      resize: multiline ? 'vertical' : undefined,
      ...inputStyle,
    };

    return (
      <IndicTransliterate
        containerClassName="transliterate-wrapper"
        containerStyles={{ width: '100%' }}
        lang="gu"
        enabled
        hideTransliterateSwitch
        value={String(displayValue)}
        onChangeText={(text) => {
          const next = maxLength && text.length > maxLength ? text.slice(0, maxLength) : text;
          onChange?.(next);
        }}
        renderComponent={({ ref: innerRef, ...renderProps }) =>
          multiline ? (
            <textarea
              {...renderProps}
              ref={(node) => {
                if (typeof innerRef === 'function') innerRef(node);
                else if (innerRef) innerRef.current = node;
              }}
              rows={rows}
              maxLength={maxLength}
              placeholder={placeholder}
              className={`pedhinamu-transliterate-input font-unicode-input ${className}`.trim()}
              style={mergedStyle}
              onBlur={(event) => {
                if (renderProps.onBlur) renderProps.onBlur(event);
                if (onBlur) onBlur(event);
              }}
            />
          ) : (
            <input
              {...renderProps}
              ref={(node) => {
                if (typeof innerRef === 'function') innerRef(node);
                else if (innerRef) innerRef.current = node;
              }}
              maxLength={maxLength}
              placeholder={placeholder}
              className={`pedhinamu-transliterate-input font-unicode-input ${className}`.trim()}
              style={mergedStyle}
              onBlur={(event) => {
                if (renderProps.onBlur) renderProps.onBlur(event);
                if (onBlur) onBlur(event);
              }}
            />
          )
        }
      />
    );
  }

  if (multiline) {
    return (
      <Input.TextArea
        value={displayValue}
        onChange={handleChange}
        onBlur={onBlur}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        status={status}
        className={`font-${font} ${className}`.trim()}
        style={inputStyle}
        {...rest}
      />
    );
  }

  return (
    <Input
      value={displayValue}
      onChange={handleChange}
      onBlur={onBlur}
      maxLength={maxLength}
      placeholder={placeholder}
      status={status}
      className={`font-${font} ${className}`.trim()}
      style={inputStyle}
      {...rest}
    />
  );
}
