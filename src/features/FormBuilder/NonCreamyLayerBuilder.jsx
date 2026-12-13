import { useEffect, useMemo, useState } from 'react';
import { Button, Dropdown, Modal, Select, Space, Tooltip, message } from 'antd';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  MoreVertical,
  PanelLeft,
  PanelLeftClose,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import NonCreamyLayerForm from './components/nonCreamyLayer/NonCreamyLayerForm';
import NonCreamyLayerPDFPreview from './components/nonCreamyLayer/NonCreamyLayerPDFPreview';
import FormBuilderSaveControls from './components/FormBuilderSaveControls';
import { FormBuilderInputModeContext } from './inputModeContext';
import { NON_CREAMY_LAYER_FORM_PAGES } from './constants/nonCreamyLayerLayout';
import {
  createNonCreamyLayerData,
  validateNonCreamyLayer,
} from './constants/nonCreamyLayerData';
import { clearPanDraft, NON_CREAMY_LAYER_DRAFT_KEY } from './utils/panDraft';
import {
  downloadNonCreamyLayerPdf,
  printNonCreamyLayerPdf,
} from './utils/nonCreamyLayerPdfExport';

export default function NonCreamyLayerBuilder({
  data,
  onChange,
  previewPages,
  onSave,
  saving = false,
  onOpenSavedForms,
  onBack,
  onReset,
  dirty = false,
}) {
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [busy, setBusy] = useState(null);
  const [fontMode, setFontMode] = useState(
    () => localStorage.getItem('form_builder_font_mode') || 'ghanshyam'
  );

  useEffect(() => {
    localStorage.setItem('form_builder_font_mode', fontMode);
  }, [fontMode]);

  const errors = useMemo(() => validateNonCreamyLayer(data), [data]);
  const pageLimit = previewPages || NON_CREAMY_LAYER_FORM_PAGES;
  const issues = useMemo(() => Object.keys(errors).length, [errors]);

  const handleDownload = async () => {
    setShowAllErrors(true);
    setBusy('download');
    try {
      await downloadNonCreamyLayerPdf(data, { maxPages: pageLimit });
      message.success(`Completed PDF downloaded (${pageLimit} pages).`);
    } catch (error) {
      message.error(error?.message || 'Could not generate the PDF.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = async () => {
    setShowAllErrors(true);
    setBusy('print');
    try {
      const result = await printNonCreamyLayerPdf(data, { maxPages: pageLimit });
      if (result === 'downloaded') {
        message.warning('Pop-ups are blocked, so the PDF was downloaded instead. Open it and print.');
      } else {
        message.success('The completed PDF was opened – use the print dialog to finish.');
      }
    } catch (error) {
      message.error(error?.message || 'Could not open the PDF for printing.');
    } finally {
      setBusy(null);
    }
  };

  const handleClear = () => {
    Modal.confirm({
      title: 'Clear the form?',
      content: 'All entered values will be removed. The saved draft on this device is not changed.',
      okText: 'Clear form',
      okButtonProps: { danger: true },
      onOk: () => {
        onChange(createNonCreamyLayerData());
        setShowAllErrors(false);
        message.success('Form cleared.');
      },
    });
  };

  const handleReset = () => {
    Modal.confirm({
      title: 'Start a new blank form?',
      content:
        'The editor will be cleared and a new record will be created on the next save. The current saved record is not deleted.',
      okText: 'Start blank',
      okButtonProps: { danger: true },
      onOk: () => {
        if (onReset) {
          onReset();
        } else {
          clearPanDraft(NON_CREAMY_LAYER_DRAFT_KEY);
          onChange(createNonCreamyLayerData());
        }
        setShowAllErrors(false);
        message.success('Started a blank Non-Creamy Layer form.');
      },
    });
  };

  const moreItems = [
    {
      key: 'clear',
      icon: <Trash2 size={14} />,
      label: 'Clear form',
      onClick: handleClear,
    },
    {
      key: 'reset',
      icon: <RotateCcw size={14} />,
      label: 'Start new blank form',
      danger: true,
      onClick: handleReset,
    },
  ];

  return (
    <FormBuilderInputModeContext.Provider value={fontMode}>
      <div className="fbs-builder non-creamy-layer-builder">
        <div className="fbs-toolbar">
          <div className="fbs-toolbar-left">
            {onBack && <Button icon={<ArrowLeft size={14} />} onClick={onBack} />}
            <Tooltip title={sidebarCollapsed ? 'Show input panel' : 'Hide input panel'}>
              <button
                type="button"
                className={`fbs-icon-btn${sidebarCollapsed ? ' is-active' : ''}`}
                onClick={() => setSidebarCollapsed((value) => !value)}
              >
                {sidebarCollapsed ? <PanelLeft size={15} /> : <PanelLeftClose size={15} />}
              </button>
            </Tooltip>
            <div className="fbs-toolbar-titles">
              <span className="fbs-toolbar-title">Non-Creamy Layer Certificate</span>
            </div>
            <button
              type="button"
              className={`fbs-status-chip${issues > 0 ? ' has-issues' : ' is-ready'}`}
              onClick={() => setShowAllErrors(true)}
              title={issues > 0 ? 'Show all pending fields' : 'All required details are filled'}
            >
              {issues > 0 ? <AlertCircle size={13} /> : <CheckCircle2 size={13} />}
              {issues > 0 ? `${issues} field${issues === 1 ? '' : 's'} pending` : 'Ready'}
            </button>
          </div>

          <Space size={8} className="fbs-toolbar-actions">
            <Select
              size="small"
              value={fontMode}
              className="input-lang-select"
              style={{ width: 115 }}
              options={[
                { value: 'ghanshyam', label: 'Ghanshyam' },
                { value: 'unicode', label: 'Unicode' },
              ]}
              onChange={setFontMode}
            />
            <FormBuilderSaveControls
              onSave={onSave}
              saving={saving}
              onOpenSavedForms={onOpenSavedForms}
              onBack={onBack}
              dirty={dirty}
            />
            <Button
              icon={<Printer size={14} />}
              loading={busy === 'print'}
              disabled={busy === 'download'}
              onClick={handlePrint}
            >
              Print
            </Button>
            <Button
              type="primary"
              icon={<Download size={14} />}
              loading={busy === 'download'}
              disabled={busy === 'print'}
              onClick={handleDownload}
            >
              Download PDF
            </Button>
            <Dropdown menu={{ items: moreItems }} trigger={['click']} placement="bottomRight">
              <Button icon={<MoreVertical size={15} />} aria-label="More actions" />
            </Dropdown>
          </Space>
        </div>

        <div className="fbs-workspace">
          <div className={`fbs-editor-pane${sidebarCollapsed ? ' is-collapsed' : ''}`}>
            <NonCreamyLayerForm
              data={data}
              onChange={onChange}
              errors={errors}
              showAllErrors={showAllErrors}
            />
          </div>

          <div className="fbs-preview-wrap">
            {sidebarCollapsed && (
              <button
                type="button"
                className="fbs-expand-btn"
                onClick={() => setSidebarCollapsed(false)}
              >
                <PanelLeft size={14} />
                Expand editor
              </button>
            )}
            <NonCreamyLayerPDFPreview data={data} previewPages={pageLimit} />
          </div>
        </div>
      </div>
    </FormBuilderInputModeContext.Provider>
  );
}
