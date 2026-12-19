import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import useTableQueryState, { useBuilderUrlActions, useBuilderViewSync, useClampTablePage } from '../../hooks/useTableQueryState';
import { Button, Card, Drawer, Input, Modal, Popconfirm, Skeleton, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import {
  Clock,
  Edit3,
  FilePlus2,
  FileText,
  Files,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import TransliterateInput from '../../components/TransliterateInput';
import PanCardBuilder from './PanCardBuilder';
import CorrectionPanBuilder from './CorrectionPanBuilder';
import MarriageBuilder from './MarriageBuilder';
import PropertyTaxBuilder from './PropertyTaxBuilder';
import NonCreamyLayerBuilder from './NonCreamyLayerBuilder';
import IncomeCertificateBuilder from './IncomeCertificateBuilder';
import { PAN_FORM_PAGES } from './constants/panLayout';
import { createPanData } from './constants/panData';
import { CORRECTION_FORM_PAGES } from './constants/correctionPanLayout';
import { createCorrectionPanData } from './constants/correctionPanData';
import { createMarriageData, MARRIAGE_FORM_PAGES } from './constants/marriageData';
import { PROPERTY_TAX_FORM_PAGES } from './constants/propertyTaxLayout';
import { createPropertyTaxData } from './constants/propertyTaxData';
import { NON_CREAMY_LAYER_FORM_PAGES } from './constants/nonCreamyLayerLayout';
import { createNonCreamyLayerData } from './constants/nonCreamyLayerData';
import { INCOME_CERTIFICATE_FORM_PAGES } from './constants/incomeCertificateLayout';
import { createIncomeCertificateData } from './constants/incomeCertificateData';
import {
  CORRECTION_DRAFT_KEY,
  INCOME_CERTIFICATE_DRAFT_KEY,
  MARRIAGE_DRAFT_KEY,
  NON_CREAMY_LAYER_DRAFT_KEY,
  PAN_DRAFT_KEY,
  PROPERTY_TAX_DRAFT_KEY,
  clearPanDraft,
  mergeFormDefaults,
  readPanDraft,
  savePanDraft,
} from './utils/panDraft';
import {
  FORM_KEY_BY_TAB,
  deriveFormTitle,
  toPersistedFormData,
} from './utils/formDataPayload';
import { ensureUnicode } from '../PedhinamuBuilder/utils/unicodeUtils';
import {
  createFormBuilderRecord,
  deleteFormBuilderRecord,
  getFormBuilderRecord,
  listFormBuilderRecords,
  updateFormBuilderRecord,
} from '../../services/formBuilder';
import './styles/formBuilder.scss';

const PAN_TAB_KEY = 'pan-new-application';
const CORRECTION_TAB_KEY = 'pan-correction';
const MARRIAGE_TAB_KEY = 'marriage-registration';
const PROPERTY_TAX_TAB_KEY = 'property-tax-name-transfer';
const NON_CREAMY_LAYER_TAB_KEY = 'non-creamy-layer';
const INCOME_CERTIFICATE_TAB_KEY = 'income-certificate';
const DEFAULT_FORM_KEY = PAN_TAB_KEY;

const SAVED_FORM_STATUS_LABELS = {
  DRAFT: 'Draft',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
};

const formatSavedAt = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';

  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Registry of the forms available in the builder. Adding a new form is only a
 * matter of appending an entry here (plus its own layout/overlay module).
 */
const FORM_TABS = [
  {
    key: PAN_TAB_KEY,
    label: 'PAN Card – New Application',
    badge: 'Form 93',
    draftKey: PAN_DRAFT_KEY,
    createData: createPanData,
    // Pages 3–5 of the template are the printed notes / filling guidelines.
    previewPages: PAN_FORM_PAGES,
    render: ({ data, onChange, previewPages, ...controls }) => (
      <PanCardBuilder
        data={data}
        onChange={onChange}
        previewPages={previewPages}
        {...controls}
      />
    ),
  },
  {
    key: CORRECTION_TAB_KEY,
    label: 'PAN Card – Correction',
    badge: 'Request',
    draftKey: CORRECTION_DRAFT_KEY,
    createData: createCorrectionPanData,
    // Pages 3–4 of the template are the printed guidelines.
    previewPages: CORRECTION_FORM_PAGES,
    render: ({ data, onChange, previewPages, ...controls }) => (
      <CorrectionPanBuilder
        data={data}
        onChange={onChange}
        previewPages={previewPages}
        {...controls}
      />
    ),
  },
  {
    key: MARRIAGE_TAB_KEY,
    label: 'Marriage Registration',
    badge: 'Gujarat',
    draftKey: MARRIAGE_DRAFT_KEY,
    createData: createMarriageData,
    previewPages: MARRIAGE_FORM_PAGES,
    render: ({ data, onChange, ...controls }) => (
      <MarriageBuilder data={data} onChange={onChange} {...controls} />
    ),
  },
  {
    key: PROPERTY_TAX_TAB_KEY,
    label: 'Property Tax – Name Transfer',
    badge: 'SMC 81',
    draftKey: PROPERTY_TAX_DRAFT_KEY,
    createData: createPropertyTaxData,
    previewPages: PROPERTY_TAX_FORM_PAGES,
    render: ({ data, onChange, previewPages, ...controls }) => (
      <PropertyTaxBuilder
        data={data}
        onChange={onChange}
        previewPages={previewPages}
        {...controls}
      />
    ),
  },
  {
    key: NON_CREAMY_LAYER_TAB_KEY,
    label: 'Non-Creamy Layer Certificate',
    badge: 'OBC / SEBC',
    draftKey: NON_CREAMY_LAYER_DRAFT_KEY,
    createData: createNonCreamyLayerData,
    previewPages: NON_CREAMY_LAYER_FORM_PAGES,
    render: ({ data, onChange, previewPages, ...controls }) => (
      <NonCreamyLayerBuilder
        data={data}
        onChange={onChange}
        previewPages={previewPages}
        {...controls}
      />
    ),
  },
  {
    key: INCOME_CERTIFICATE_TAB_KEY,
    label: 'Income Certificate (આવકનો દાખલો)',
    badge: 'Appendix 1 & 2',
    draftKey: INCOME_CERTIFICATE_DRAFT_KEY,
    createData: createIncomeCertificateData,
    previewPages: INCOME_CERTIFICATE_FORM_PAGES,
    render: ({ data, onChange, previewPages, ...controls }) => (
      <IncomeCertificateBuilder
        data={data}
        onChange={onChange}
        previewPages={previewPages}
        initialCoordEditor={typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('coords') === '1'}
        {...controls}
      />
    ),
  },
];

const confirmDiscardChanges = () =>
  new Promise((resolve) => {
    Modal.confirm({
      title: 'Unsaved Changes',
      content:
        'If you go back, any unsaved changes will be lost. Do you really want to go back?',
      okText: 'Yes, Go Back',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });

const confirmOverwrite = () =>
  new Promise((resolve) => {
    Modal.confirm({
      title: 'This form was updated somewhere else',
      content:
        'Another tab or device saved a newer version. Do you want to overwrite it with the values in this editor?',
      okText: 'Overwrite',
      okButtonProps: { danger: true },
      cancelText: 'Keep editing',
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });

export default function FormBuilderPage() {
  const { formKey } = useParams();
  const activeTab = FORM_TABS.find((tab) => tab.key === formKey);

  const restoredDrafts = useMemo(
    () =>
      Object.fromEntries(
        FORM_TABS.map((tab) => [tab.key, readPanDraft(tab.draftKey, tab.createData)])
      ),
    []
  );

  const [formState, setFormState] = useState(() =>
    Object.fromEntries(
      FORM_TABS.map((tab) => [
        tab.key,
        restoredDrafts[tab.key]?.data || tab.createData(),
      ])
    )
  );

  const [records, setRecords] = useState(() =>
    Object.fromEntries(
      FORM_TABS.map((tab) => {
        const draft = restoredDrafts[tab.key];
        return [
          tab.key,
          {
            id: draft?.recordId || null,
            revision: draft?.revision || null,
            title: draft?.recordId ? deriveFormTitle(tab.key, draft.data) : '',
            // A local-only draft has never been saved to the account.
            dirty: Boolean(draft?.savedAt && !draft?.recordId),
          },
        ];
      })
    )
  );

  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState('list');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerFormKey, setDrawerFormKey] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [savedRecords, setSavedRecords] = useState([]);

  const { enterBuilderInUrl, exitBuilderInUrl } = useBuilderUrlActions();

  const {
    page,
    pageSize,
    search: listSearch,
    setPage,
    setSearch: setListSearch,
    getPaginationProps,
  } = useTableQueryState({ defaultPageSize: 10 });

  useEffect(() => {
    const handler = (event) => {
      const hasUnsaved = Object.values(records).some((record) => record.dirty);
      if (!hasUnsaved) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [records]);

  // Accepts a plain value or an updater function (used by the async uploads,
  // where several images can finish at the same time).
  const updateForm = (key, value) => {
    setFormState((previous) => ({
      ...previous,
      [key]: typeof value === 'function' ? value(previous[key]) : value,
    }));

    setRecords((previous) => {
      if (previous[key]?.dirty) return previous;
      return {
        ...previous,
        [key]: { ...previous[key], dirty: true },
      };
    });
  };

  const resetActiveForm = () => {
    if (!activeTab) return;
    const key = activeTab.key;
    setFormState((previous) => ({ ...previous, [key]: activeTab.createData() }));
    setRecords((previous) => ({
      ...previous,
      [key]: { id: null, revision: null, title: '', dirty: false },
    }));
    clearPanDraft(activeTab.draftKey);
  };

  const saveActiveForm = async () => {
    if (!activeTab || saving) return;

    const key = activeTab.key;
    const current = records[key];
    const data = formState[key];
    const persisted = toPersistedFormData(data, key);
    const title = deriveFormTitle(key, data);

    const payload = {
      formKey: FORM_KEY_BY_TAB[key],
      title,
      clientName: title,
      status: 'COMPLETED',
      data: persisted,
    };

    setSaving(true);
    try {
      let record;
      let revision = current?.revision || null;

      // Older local drafts may have a record id but no revision. Fetch the
      // current revision first so the save can still update the same record.
      if (current?.id && !revision) {
        try {
          const existing = await getFormBuilderRecord(current.id);
          revision = existing.revision;
        } catch (error) {
          if (error?.response?.status !== 404) throw error;
        }
      }

      if (current?.id && revision) {
        try {
          record = await updateFormBuilderRecord(current.id, {
            ...payload,
            revision,
          });
        } catch (error) {
          if (error?.response?.status === 409) {
            const overwrite = await confirmOverwrite();
            if (!overwrite) return;
            record = await updateFormBuilderRecord(current.id, {
              ...payload,
              revision: error.response.data?.revision,
            });
          } else if (error?.response?.status === 404) {
            // The saved record was deleted elsewhere; save a fresh one.
            record = await createFormBuilderRecord(payload);
          } else {
            throw error;
          }
        }
      } else {
        record = await createFormBuilderRecord(payload);
      }

      setRecords((previous) => ({
        ...previous,
        [key]: {
          id: record.id,
          revision: record.revision,
          title: record.title,
          dirty: false,
        },
      }));

      // Keep the full editor state (including images) on this device. Only the
      // typed fields were sent to the server.
      const cached = savePanDraft(data, activeTab.draftKey, {
        recordId: record.id,
        revision: record.revision,
      });
      if (!cached) {
        message.warning(
          'Saved to your account, but the local image cache is full. The uploaded images were not cached on this device.'
        );
      }

      message.success('Form saved to your account.');
    } catch (error) {
      message.error(
        error?.response?.data?.error ||
        'Could not save the form. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const loadSavedRecords = async () => {
    if (!activeTab) return;
    setDrawerLoading(true);
    try {
      const result = await listFormBuilderRecords({
        formKey: FORM_KEY_BY_TAB[activeTab.key],
        limit: 100,
      });
      setSavedRecords(result.records || []);
    } catch (error) {
      message.error(
        error?.response?.data?.error || 'Could not load your saved forms.'
      );
    } finally {
      setDrawerLoading(false);
    }
  };

  const openSavedForms = () => {
    if (!activeTab) return;
    setDrawerFormKey(activeTab.key);
    setDrawerOpen(true);
    loadSavedRecords();
  };

  useEffect(() => {
    if (!activeTab) return;
    setViewMode('list');
    loadSavedRecords();
  }, [activeTab?.key]);

  const handleAddNew = () => {
    resetActiveForm();
    setViewMode('builder');
    enterBuilderInUrl('');
  };

  const handleBackToList = async () => {
    if (records[activeTab?.key]?.dirty) {
      const discard = await confirmDiscardChanges();
      if (!discard) return;
    }
    setViewMode('list');
    exitBuilderInUrl();
    loadSavedRecords();
  };

  const openSavedRecord = async (id, skipConfirm = false, syncUrl = true) => {
    if (!activeTab) return;
    const key = activeTab.key;

    if (!skipConfirm && records[key]?.dirty) {
      const discard = await confirmDiscardChanges();
      if (!discard) return;
    }

    setDrawerLoading(true);
    try {
      const record = await getFormBuilderRecord(id);
      const merged = mergeFormDefaults(activeTab.createData, record.data);
      const local = readPanDraft(activeTab.draftKey, activeTab.createData);

      // Uploaded images are device-local. Only reuse them when this device's
      // cache belongs to the same saved record.
      const next =
        local?.recordId === record.id
          ? {
            ...merged,
            photo: local.data.photo ?? null,
            signature: local.data.signature ?? null,
            signatureAspect: local.data.signatureAspect ?? null,
            signaturePlacements: local.data.signaturePlacements ?? null,
            documents: local.data.documents ?? [],
          }
          : merged;

      setFormState((previous) => ({ ...previous, [key]: next }));
      setRecords((previous) => ({
        ...previous,
        [key]: {
          id: record.id,
          revision: record.revision,
          title: record.title,
          dirty: false,
        },
      }));
      savePanDraft(next, activeTab.draftKey, {
        recordId: record.id,
        revision: record.revision,
      });
      setDrawerOpen(false);
      setViewMode('builder');
      if (syncUrl) enterBuilderInUrl(record.id);
      message.success(`Opened “${record.title || 'saved form'}”.`);
    } catch (error) {
      message.error(
        error?.response?.data?.error || 'Could not open the saved form.'
      );
    } finally {
      setDrawerLoading(false);
    }
  };

  useBuilderViewSync({
    mode: viewMode,
    listModeValue: 'list',
    onReturnToList: () => setViewMode('list'),
    onOpenFromUrl: (docId) => openSavedRecord(docId, true, false),
    canOpenFromUrl: Boolean(activeTab),
  });

  const isGujaratiForm =
    activeTab?.key === MARRIAGE_TAB_KEY || activeTab?.key === PROPERTY_TAX_TAB_KEY;
  const displayText = (val) => (isGujaratiForm && val ? ensureUnicode(val) : val);

  const filteredRecords = useMemo(() => {
    return savedRecords.filter((item) => {
      if (!listSearch.trim()) return true;
      const q = listSearch.toLowerCase();
      return (
        (displayText(item.title) || '').toLowerCase().includes(q) ||
        (displayText(item.clientName) || '').toLowerCase().includes(q) ||
        (item.zone || '').toLowerCase().includes(q)
      );
    });
  }, [savedRecords, listSearch, isGujaratiForm]);

  useClampTablePage({
    page,
    pageSize,
    total: filteredRecords.length,
    isLoading: drawerLoading,
    setPage,
  });

  const deleteSavedRecord = async (id) => {
    if (!activeTab) return;
    const key = activeTab.key;

    try {
      await deleteFormBuilderRecord(id);
      setSavedRecords((previous) => previous.filter((item) => item.id !== id));

      if (records[key]?.id === id) {
        // Keep the editor contents, but detach them from the deleted record so
        // the next save creates a new one.
        setRecords((previous) => ({
          ...previous,
          [key]: { id: null, revision: null, title: '', dirty: true },
        }));
        const local = readPanDraft(activeTab.draftKey, activeTab.createData);
        if (local) {
          savePanDraft(local.data, activeTab.draftKey, {
            recordId: null,
            revision: null,
          });
        }
      }

      message.success('Saved form deleted.');
    } catch (error) {
      message.error(
        error?.response?.data?.error || 'Could not delete the saved form.'
      );
    }
  };

  if (!activeTab) {
    return <Navigate to={`/app/tools/form-builder/${DEFAULT_FORM_KEY}`} replace />;
  }

  const currentRecord = records[activeTab.key];

  if (viewMode === 'list') {
    const unicodeCellStyle = isGujaratiForm
      ? { fontFamily: "'Anek Gujarati', 'Noto Sans Gujarati', system-ui, sans-serif" }
      : undefined;

    const columns = [
      {
        title: 'Document Title',
        dataIndex: 'title',
        key: 'title',
        render: (text, record) => (
          <Button
            type="link"
            style={{ padding: 0, fontWeight: 600, height: 'auto', textAlign: 'left', ...unicodeCellStyle }}
            onClick={() => openSavedRecord(record.id, true)}
          >
            {displayText(text) || 'Untitled Form'}
          </Button>
        ),
      },
      {
        title: 'Applicant / Client',
        dataIndex: 'clientName',
        key: 'clientName',
        render: (val) => (
          <span style={unicodeCellStyle}>{displayText(val) || '-'}</span>
        ),
      },
      ...(activeTab.key === MARRIAGE_TAB_KEY
        ? [
          {
            title: 'Zone',
            dataIndex: 'zone',
            key: 'zone',
            width: 160,
            render: (val) => val || '-',
          },
        ]
        : []),
      {
        title: 'Status',
        dataIndex: 'status',
        key: 'status',
        width: 140,
        render: (val) => (
          <Tag color={val === 'COMPLETED' ? 'green' : 'default'}>
            {val || 'SAVED'}
          </Tag>
        ),
      },
      {
        title: 'Last Updated',
        dataIndex: 'updatedAt',
        key: 'updatedAt',
        width: 160,
        render: (val) => (val ? new Date(val).toLocaleDateString('en-IN') : '-'),
      },
      {
        title: 'Actions',
        key: 'actions',
        width: 120,
        align: 'right',
        render: (_, record) => (
          <Space size={4}>
            <Tooltip title="Edit">
              <Button
                type="text"
                size="small"
                icon={<Edit3 size={15} />}
                onClick={() => openSavedRecord(record.id, true)}
              />
            </Tooltip>
            <Popconfirm
              title="Delete saved form?"
              description="This cannot be undone."
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => deleteSavedRecord(record.id)}
            >
              <Tooltip title="Delete">
                <Button type="text" size="small" danger icon={<Trash2 size={15} />} />
              </Tooltip>
            </Popconfirm>
          </Space>
        ),
      },
    ];

    return (
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Typography.Title level={3} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
              {activeTab.label}
            </Typography.Title>
            <Tag color="blue" style={{ borderRadius: 999, fontWeight: 600, fontSize: 12, padding: '2px 10px', margin: 0 }}>
              ({savedRecords.length})
            </Tag>
          </div>
          <Button type="primary" icon={<Plus size={16} />} onClick={handleAddNew}>
            Add New {activeTab.label}
          </Button>
        </div>

        <Card
          styles={{ body: { padding: 0 } }}
          style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid #e2e8f0' }}
        >
          <div
            style={{
              padding: '14px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              borderBottom: '1px solid #f1f5f9',
              background: '#fff',
            }}
          >
            {isGujaratiForm ? (
              <div style={{ position: 'relative', width: 340 }}>
                <TransliterateInput
                  placeholder={`Search ${activeTab.label} (English / Gujarati)...`}
                  value={listSearch}
                  onChange={(val) => setListSearch(val, { replace: true })}
                  style={{
                    height: 32,
                    fontSize: 14,
                    borderRadius: 6,
                    padding: listSearch ? '4px 28px 4px 12px' : '4px 12px',
                  }}
                />
                {listSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setListSearch('', { replace: true })}
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 2,
                      display: 'flex',
                      alignItems: 'center',
                      zIndex: 2,
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            ) : (
              <Input
                placeholder={`Search ${activeTab.label} records...`}
                prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value, { replace: true })}
                allowClear
                style={{ width: 320, padding: '4px 12px' }}
              />
            )}
            <Button
              icon={<RefreshCw size={14} />}
              onClick={loadSavedRecords}
              loading={drawerLoading}
            >
              Refresh
            </Button>
          </div>

          <Table
            className="modern-dashboard-table form-builder-list-table"
            columns={columns}
            dataSource={filteredRecords}
            rowKey="id"
            loading={drawerLoading}
            scroll={{ x: 'max-content', y: 'calc(100vh - 320px)' }}
            pagination={getPaginationProps({ showSizeChanger: false })}
            locale={{
              emptyText: `No saved ${activeTab.label} forms yet. Click "Add New ${activeTab.label}" to create one.`,
            }}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="form-builder-page">
      <div className="fbs-tab-content">
        <div key={activeTab.key} className="fbs-tab-pane" role="tabpanel">
          {activeTab.render({
            data: formState[activeTab.key],
            onChange: (value) => updateForm(activeTab.key, value),
            previewPages: activeTab.previewPages,
            onSave: saveActiveForm,
            saving,
            onOpenSavedForms: openSavedForms,
            onBack: handleBackToList,
            onReset: resetActiveForm,
            dirty: Boolean(currentRecord?.dirty),
          })}
        </div>
      </div>

      <Drawer
        open={drawerOpen && drawerFormKey === activeTab.key}
        onClose={() => setDrawerOpen(false)}
        size={460}
        placement="right"
        classNames={{
          root: 'fb-saved-drawer',
          section: 'fb-saved-drawer-panel',
          header: 'fb-saved-drawer-header',
          body: 'fb-saved-drawer-body',
        }}
        title={
          <div className="fb-saved-drawer-heading">
            <span className="fb-saved-drawer-heading-icon">
              <FolderOpen size={17} />
            </span>
            <span className="fb-saved-drawer-heading-text">
              <span className="fb-saved-drawer-heading-title">Saved forms</span>
              <span className="fb-saved-drawer-heading-sub">{activeTab.label}</span>
            </span>
          </div>
        }
      >
        {/* <div className="fb-saved-note">
          <span className="fb-saved-note-icon">
            <Info size={15} />
          </span>
          <div className="fb-saved-note-copy">
            <strong>Only typed fields are saved</strong>
            <p>Photographs, signatures and documents stay on this device.</p>
          </div>
        </div> */}

        <div className="fb-saved-toolbar">
          <div className="fb-saved-count">
            <Files size={14} />
            <span>
              {savedRecords.length} saved form{savedRecords.length === 1 ? '' : 's'}
            </span>
          </div>

          <div>
            <Button
              type="primary"
              className="fb-saved-new-btn"
              aria-label="New form"
              icon={<FilePlus2 size={15} />}
              onClick={async () => {
                if (currentRecord?.dirty) {
                  const discard = await confirmDiscardChanges();
                  if (!discard) return;
                }
                resetActiveForm();
                setDrawerOpen(false);
              }}
            >
              New form
            </Button>
            <Button
              type="text"
              size="small"
              className="fb-saved-refresh"
              icon={<RefreshCw size={14} />}
              loading={drawerLoading}
              onClick={loadSavedRecords}
            />
          </div>

        </div>

        <Skeleton loading={drawerLoading} active title={false} paragraph={{ rows: 7 }}>
          {savedRecords.length === 0 ? (
            <div className="fb-saved-empty">
              <span className="fb-saved-empty-icon">
                <Files size={22} />
              </span>
              <h4>No saved forms yet</h4>
              <p>Fill the editor on the left and press Save to keep a copy in your account.</p>
              <Button
                type="primary"
                icon={<FilePlus2 size={14} />}
                onClick={() => {
                  resetActiveForm();
                  setDrawerOpen(false);
                }}
              >
                Start a new form
              </Button>
            </div>
          ) : (
            <div className="fb-saved-list">
              {savedRecords.map((item) => (
                <article className="fb-saved-row" key={item.id}>
                  <span className="fb-saved-row-icon">
                    <FileText size={16} />
                  </span>

                  <div className="fb-saved-row-copy">
                    <div className="fb-saved-row-heading">
                      <h4 title={item.title || 'Untitled form'}>
                        {item.title || 'Untitled form'}
                      </h4>
                      <span className={`fb-saved-row-status is-${(
                        item.status || 'DRAFT'
                      ).toLowerCase()}`}>
                        {SAVED_FORM_STATUS_LABELS[item.status] || 'Draft'}
                      </span>
                    </div>
                    <div className="fb-saved-row-meta">
                      <Clock size={12} />
                      <span>Updated {formatSavedAt(item.updatedAt)}</span>
                    </div>
                  </div>

                  <div className="fb-saved-row-actions">
                    <Button
                      type="link"
                      size="small"
                      className="fb-saved-open-btn"
                      icon={<FolderOpen size={14} />}
                      onClick={() => openSavedRecord(item.id)}
                    >
                      Open
                    </Button>
                    <Popconfirm
                      title="Delete this saved form?"
                      description="It will be hidden from your saved forms."
                      okText="Delete"
                      cancelText="Cancel"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => deleteSavedRecord(item.id)}
                    >
                      <Button
                        type="link"
                        size="small"
                        danger
                        className="fb-saved-delete-btn"
                        icon={<Trash2 size={14} />}
                      >
                        Delete
                      </Button>
                    </Popconfirm>
                  </div>
                </article>
              ))}
            </div>
          )}
        </Skeleton>
      </Drawer>
    </div>
  );
}
