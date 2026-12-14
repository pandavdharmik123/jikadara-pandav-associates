import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, InputNumber, Select, Space, Tag, Tooltip, message } from 'antd';
import { RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import PanPdfPreview from '../PanPdfPreview';
import api from '../../../../services/api';
import useAuthStore from '../../../../store/authStore';
import {
  INCOME_CERTIFICATE_FIELD_META,
  INCOME_CERTIFICATE_FORM_PAGES,
  INCOME_CERTIFICATE_LAYOUT,
  INCOME_CERTIFICATE_PAGE,
  INCOME_CERTIFICATE_TEMPLATE_URL,
} from '../../constants/incomeCertificateLayout';
import { buildIncomeCertificateOverlays } from '../../utils/incomeCertificateOverlay';

function getBaseGeometry(fieldId) {
  const [pageKey, key] = String(fieldId || '').split('.');
  return INCOME_CERTIFICATE_LAYOUT?.[pageKey]?.[key] || { x: 40, top: 40, w: 120, h: 15, align: 'left' };
}

export default function IncomeCertificatePDFPreview({
  data,
  showCoordEditor = false,
  onToggleCoordEditor,
  highlightedFieldId = null,
  coordOverrides = {},
  onCoordOverridesChange,
}) {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';
  const [selectedFieldId, setSelectedFieldId] = useState(INCOME_CERTIFICATE_FIELD_META[0].id);
  const [savingCoords, setSavingCoords] = useState(false);

  const previewPages = INCOME_CERTIFICATE_FORM_PAGES;

  const mergedData = useMemo(
    () => ({
      ...data,
      __coordOverrides: coordOverrides,
    }),
    [data, coordOverrides]
  );

  const buildOverlays = useCallback(
    (d) => buildIncomeCertificateOverlays(d, coordOverrides),
    [coordOverrides]
  );

  useEffect(() => {
    if (highlightedFieldId) {
      setSelectedFieldId(highlightedFieldId);
    }
  }, [highlightedFieldId]);

  const currentGeom = useMemo(() => {
    const base = getBaseGeometry(selectedFieldId);
    return { ...base, ...(coordOverrides[selectedFieldId] || {}) };
  }, [selectedFieldId, coordOverrides]);

  const updateSelectedGeom = (patch) => {
    if (!onCoordOverridesChange) return;
    onCoordOverridesChange({
      ...coordOverrides,
      [selectedFieldId]: {
        ...currentGeom,
        ...patch,
      },
    });
  };

  const handleSaveCoords = async () => {
    setSavingCoords(true);
    try {
      await api.put('/form-builder/income-certificate/coordinates', {
        coordinates: coordOverrides,
      });
      message.success('PDF coordinate settings saved');
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to save coordinates');
    } finally {
      setSavingCoords(false);
    }
  };

  const handleResetField = () => {
    if (!onCoordOverridesChange) return;
    const next = { ...coordOverrides };
    delete next[selectedFieldId];
    onCoordOverridesChange(next);
  };

  if (!isAdmin || !showCoordEditor) {
    return (
      <PanPdfPreview
        data={mergedData}
        previewPages={previewPages}
        templateUrl={INCOME_CERTIFICATE_TEMPLATE_URL}
        buildOverlays={buildOverlays}
        pageSize={INCOME_CERTIFICATE_PAGE}
        templateLabel="Income Certificate"
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
      <div
        style={{
          padding: '10px 12px',
          background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <Tag color="purple" icon={<SlidersHorizontal size={11} />}>
          Admin Coordinate Editor
        </Tag>
        <Select
          size="small"
          showSearch
          style={{ width: 220 }}
          value={selectedFieldId}
          onChange={setSelectedFieldId}
          optionFilterProp="label"
          options={INCOME_CERTIFICATE_FIELD_META.map((f) => ({
            value: f.id,
            label: `P${f.page}: ${f.label}`,
          }))}
        />
        <Space size={4}>
          <span style={{ fontSize: 11 }}>X:</span>
          <InputNumber size="small" style={{ width: 62 }} value={currentGeom.x} onChange={(v) => updateSelectedGeom({ x: Number(v ?? 0) })} />
          <span style={{ fontSize: 11 }}>Y:</span>
          <InputNumber size="small" style={{ width: 62 }} value={currentGeom.top} onChange={(v) => updateSelectedGeom({ top: Number(v ?? 0) })} />
          <span style={{ fontSize: 11 }}>W:</span>
          <InputNumber size="small" style={{ width: 62 }} value={currentGeom.w} onChange={(v) => updateSelectedGeom({ w: Number(v ?? 20) })} />
          <span style={{ fontSize: 11 }}>Size:</span>
          <InputNumber size="small" style={{ width: 56 }} min={6} max={24} value={currentGeom.size ?? 13} onChange={(v) => updateSelectedGeom({ size: Number(v ?? 13) })} />
          <Select
            size="small"
            style={{ width: 82 }}
            value={currentGeom.align || 'left'}
            onChange={(v) => updateSelectedGeom({ align: v })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Center' },
              { value: 'right', label: 'Right' },
            ]}
          />
        </Space>
        <Space size={6} style={{ marginLeft: 'auto' }}>
          <Tooltip title="Reset selected field">
            <Button size="small" icon={<RotateCcw size={13} />} onClick={handleResetField} />
          </Tooltip>
          <Button size="small" type="primary" icon={<Save size={13} />} loading={savingCoords} onClick={handleSaveCoords}>
            Save Coords
          </Button>
          {onToggleCoordEditor && (
            <Button size="small" onClick={onToggleCoordEditor}>
              Close
            </Button>
          )}
        </Space>
      </div>

      <PanPdfPreview
        data={mergedData}
        previewPages={previewPages}
        templateUrl={INCOME_CERTIFICATE_TEMPLATE_URL}
        buildOverlays={buildOverlays}
        pageSize={INCOME_CERTIFICATE_PAGE}
        templateLabel="Income Certificate"
      />
    </div>
  );
}
