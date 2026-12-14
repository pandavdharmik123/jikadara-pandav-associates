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
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import IncomeCertificateForm from './components/incomeCertificate/IncomeCertificateForm';
import IncomeCertificatePDFPreview from './components/incomeCertificate/IncomeCertificatePDFPreview';
import FormBuilderSaveControls from './components/FormBuilderSaveControls';
import { FormBuilderInputModeContext } from './inputModeContext';
import {
  createIncomeCertificateData,
  validateIncomeCertificate,
} from './constants/incomeCertificateData';
import { clearPanDraft, INCOME_CERTIFICATE_DRAFT_KEY } from './utils/panDraft';
import {
  downloadIncomeCertificatePdf,
  printIncomeCertificatePdf,
} from './utils/incomeCertificatePdfExport';
import api from '../../services/api';
import useAuthStore from '../../store/authStore';

export default function IncomeCertificateBuilder({
  data,
  onChange,
  onSave,
  saving = false,
  onOpenSavedForms,
  onBack,
  onReset,
  dirty = false,
  initialCoordEditor = false,
}) {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';

  const [showAllErrors, setShowAllErrors] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [busy, setBusy] = useState(null);
  const [showCoordEditor, setShowCoordEditor] = useState(Boolean(initialCoordEditor));
  const [highlightedFieldId, setHighlightedFieldId] = useState(null);
  const [coordOverrides, setCoordOverrides] = useState({});
  const [fontMode, setFontMode] = useState(
    () => localStorage.getItem('form_builder_font_mode') || 'ghanshyam'
  );

  useEffect(() => {
    localStorage.setItem('form_builder_font_mode', fontMode);
  }, [fontMode]);

  useEffect(() => {
    let mounted = true;
    api
      .get('/form-builder/income-certificate/coordinates')
      .then((res) => {
        if (mounted && res?.data?.coordinates) {
          setCoordOverrides(res.data.coordinates);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const errors = useMemo(() => validateIncomeCertificate(data), [data]);
  const issues = useMemo(() => Object.keys(errors).length, [errors]);

  const handleDownload = async (appendix = 'combined') => {
    setShowAllErrors(true);
    setBusy(`download-${appendix}`);
    try {
      await downloadIncomeCertificatePdf(data, { appendix, coordOverrides });
      message.success('Income Certificate PDF downloaded.');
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
      const result = await printIncomeCertificatePdf(data, { appendix: 'combined', coordOverrides });
      if (result === 'downloaded') {
        message.warning('Pop-ups are blocked, so the PDF was downloaded instead.');
      } else {
        message.success('The completed PDF was opened for printing.');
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
      content: 'All entered values will be removed.',
      okText: 'Clear form',
      okButtonProps: { danger: true },
      onOk: () => {
        clearPanDraft(INCOME_CERTIFICATE_DRAFT_KEY);
        onChange(createIncomeCertificateData());
        setShowAllErrors(false);
        message.info('Form cleared.');
      },
    });
  };

  const moreItems = [
    {
      key: 'download-app1',
      icon: <Download size={14} />,
      label: 'Download Appendix 1 (Pages 1–2)',
      onClick: () => handleDownload('1'),
    },
    {
      key: 'download-app2',
      icon: <Download size={14} />,
      label: 'Download Appendix 2 (Page 3)',
      onClick: () => handleDownload('2'),
    },
    { type: 'divider' },
    {
      key: 'reset',
      icon: <RotateCcw size={14} />,
      label: 'Start blank',
      onClick: onReset,
    },
    {
      key: 'clear',
      icon: <Trash2 size={14} />,
      label: 'Clear form',
      danger: true,
      onClick: handleClear,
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
              <span className="fbs-toolbar-title">Income Certificate</span>
            </div>
            <button
              type="button"
              className={`fbs-status-chip${issues > 0 ? ' has-issues' : ' is-ready'}`}
              onClick={() => setShowAllErrors(true)}
              title={issues > 0 ? 'Show all pending fields' : 'All required details are filled'}
            >
              {issues > 0 ? <AlertCircle size={13} /> : <CheckCircle2 size={13} />}
              {issues > 0 ? `${issues} pending` : 'Ready'}
            </button>
          </div>

          <Space size={6} className="fbs-toolbar-actions">
            <Select
              size="small"
              value={fontMode}
              className="input-lang-select"
              style={{ width: 105 }}
              options={[
                { value: 'ghanshyam', label: 'Ghanshyam' },
                { value: 'unicode', label: 'Unicode' },
              ]}
              onChange={setFontMode}
            />
            {isAdmin && (
              <Tooltip title="Admin PDF Coordinate Settings">
                <Button
                  size="small"
                  type={showCoordEditor ? 'primary' : 'default'}
                  icon={<SlidersHorizontal size={14} />}
                  onClick={() => setShowCoordEditor((v) => !v)}
                />
              </Tooltip>
            )}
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
              disabled={busy === 'download-combined'}
              onClick={handlePrint}
            >
              Print
            </Button>
            <Button
              type="primary"
              icon={<Download size={14} />}
              loading={busy === 'download-combined'}
              disabled={busy === 'print'}
              onClick={() => handleDownload('combined')}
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
            <IncomeCertificateForm
              data={data}
              onChange={onChange}
              errors={errors}
              showAllErrors={showAllErrors}
              onFocusField={setHighlightedFieldId}
            />
          </div>
          <IncomeCertificatePDFPreview
            data={data}
            showCoordEditor={showCoordEditor}
            onToggleCoordEditor={() => setShowCoordEditor((v) => !v)}
            highlightedFieldId={highlightedFieldId}
            coordOverrides={coordOverrides}
            onCoordOverridesChange={setCoordOverrides}
          />
        </div>
      </div>
    </FormBuilderInputModeContext.Provider>
  );
}
