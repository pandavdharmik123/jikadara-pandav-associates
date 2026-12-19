import { useState } from 'react';
import { Button, Input, Select, Space, Tag, Tooltip, Typography, message } from 'antd';
import { Copy, Eraser, Languages, Loader2, Sparkles } from 'lucide-react';
import {
  MAX_TRANSLATE_TEXT_LENGTH,
  translateLegalText,
} from './translateService';

const { TextArea } = Input;
const { Text } = Typography;

const ENGLISH_TARGET_DIRECTIONS = [
  { value: 'gu-en', label: 'Gujarati → English' },
  { value: 'auto-en', label: 'Auto detect → English' },
];

/**
 * Compact reusable Gemini AI Gujarati -> English legal translation field.
 * Lets users paste Gujarati property schedule text, translate it via /api/translate,
 * and edit the resulting English output stored in the parent form.
 */
export default function LegalTranslateField({
  label = 'Complete Property Description',
  sourceValue = '',
  onSourceChange,
  value = '',
  onChange,
  accentColor = '#2563eb',
  sourcePlaceholder = 'ગુજરાતી મિલકતની વિગત / શેડ્યૂલ અહીં પેસ્ટ કરો... (Paste Gujarati schedule text here)',
  outputPlaceholder = 'Translated English description appears here (or type/edit manually)...',
}) {
  const [direction, setDirection] = useState('gu-en');
  const [isTranslating, setIsTranslating] = useState(false);
  const [model, setModel] = useState('');
  const [error, setError] = useState('');

  const [sourceLang, targetLang] = direction.split('-');
  const canTranslate = sourceValue.trim().length > 0 && !isTranslating;

  const handleTranslate = async () => {
    if (!sourceValue.trim()) {
      message.warning('Please paste Gujarati schedule text to translate.');
      return;
    }
    if (sourceValue.length > MAX_TRANSLATE_TEXT_LENGTH) {
      message.error(
        `Please keep the text under ${MAX_TRANSLATE_TEXT_LENGTH.toLocaleString('en-IN')} characters.`
      );
      return;
    }

    setIsTranslating(true);
    setError('');
    try {
      const result = await translateLegalText({
        text: sourceValue,
        sourceLang,
        targetLang,
      });
      setModel(result.model);
      onChange?.(result.translation);
      message.success('Translated to English.');
    } catch (err) {
      const errMsg = err?.message || 'Translation failed.';
      setError(errMsg);
      message.error(errMsg);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleKeyDown = (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      handleTranslate();
    }
  };

  const handleCopy = async () => {
    if (!value.trim()) {
      message.warning('Nothing to copy yet.');
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      message.success('English description copied.');
    } catch {
      message.error('Could not copy to the clipboard.');
    }
  };

  const handleClearAll = () => {
    onSourceChange?.('');
    onChange?.('');
    setModel('');
    setError('');
  };

  return (
    <div
      style={{
        border: '1px solid #e2e8f0',
        borderRadius: 10,
        padding: 12,
        background: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Space size={6}>
          <Languages size={15} color={accentColor} />
          <Text strong style={{ fontSize: 13 }}>{label}</Text>
          <Tag color="purple" icon={<Sparkles size={11} />} style={{ marginInlineEnd: 0, borderRadius: 999 }}>
            AI Translate
          </Tag>
          {model ? <Tag style={{ marginInlineEnd: 0 }}>{model}</Tag> : null}
        </Space>

        <Space size={6} wrap>
          <Select
            size="small"
            aria-label="Property translation direction"
            value={direction}
            onChange={setDirection}
            options={ENGLISH_TARGET_DIRECTIONS}
            style={{ width: 170 }}
          />
          <Button
            size="small"
            onClick={handleClearAll}
            disabled={!sourceValue && !value}
            icon={<Eraser size={13} />}
          >
            Clear
          </Button>
        </Space>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text type="secondary" style={{ fontSize: 11.5, fontWeight: 600 }}>
            ગુજરાતી શેડ્યૂલ / Gujarati Schedule Input
          </Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {sourceValue.length.toLocaleString('en-IN')} / {MAX_TRANSLATE_TEXT_LENGTH.toLocaleString('en-IN')}
          </Text>
        </div>
        <TextArea
          rows={3}
          value={sourceValue}
          onChange={(e) => onSourceChange?.(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={sourcePlaceholder}
          spellCheck={false}
          style={{ background: '#ffffff' }}
        />
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginTop: 6,
          }}
        >
          <Text type="secondary" style={{ fontSize: 11 }}>
            Paste Gujarati schedule and click Translate (or press Ctrl/⌘ + Enter)
          </Text>
          <Button
            type="primary"
            size="small"
            onClick={handleTranslate}
            loading={isTranslating}
            disabled={!canTranslate}
            icon={isTranslating ? <Loader2 size={13} /> : <Sparkles size={13} />}
            style={{ backgroundColor: accentColor, borderColor: accentColor }}
          >
            Translate to English
          </Button>
        </div>
      </div>

      {error ? (
        <div
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            fontSize: 12,
            color: '#b91c1c',
          }}
        >
          {error}
        </div>
      ) : null}

      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 4,
          }}
        >
          <Text type="secondary" style={{ fontSize: 11.5, fontWeight: 600 }}>
            English Complete Property Description (Used in Document)
          </Text>
          <Tooltip title="Copy English description">
            <Button
              size="small"
              type="text"
              icon={<Copy size={13} />}
              onClick={handleCopy}
              disabled={!value.trim()}
            >
              Copy
            </Button>
          </Tooltip>
        </div>
        <TextArea
          rows={4}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={outputPlaceholder}
          style={{ background: '#ffffff' }}
        />
        <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 4 }}>
          Always verify survey numbers, plot/flat details, areas, and names before finalizing the document.
        </Text>
      </div>
    </div>
  );
}
