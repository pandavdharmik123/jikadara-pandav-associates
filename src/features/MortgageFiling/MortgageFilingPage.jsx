import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { DATE_PICKER_FORMATS } from '../../utils/datePickerFormats';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  DatePicker,
  Empty,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit,
  FileDown,
  FileText,
  FolderOpen,
  Landmark,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import dayjs from 'dayjs';
import useAuthStore from '../../store/authStore';
import {
  fetchMoeTemplates,
  fetchMoeDocuments,
  fetchMoeDocument,
  createMoeDocument,
  updateMoeDocument,
  duplicateMoeDocument,
  deleteMoeDocument,
  generateMoePreviewDocxBlob,
  downloadMoeDocx,
  downloadMoePdf,
} from './moeApi';
import {
  TITLE_DOCUMENT_TYPES,
  buildTitleDocumentSegments,
  formatIndianAmount,
  getDefaultRrForDocumentType,
  isDefaultRrValue,
  numberToIndianRupeesWords,
  syncBorrowersFromSecurityProviders,
  validateMoeFormData,
} from './utils/moeHelpers';
import LegalTranslateField from '../AITranslator/LegalTranslateField';
import {
  buildFacilitySelectOptions,
  buildSanctionRefNo,
  createUnifiedFacilityItem,
  getDropdownValueForFacility,
  normalizeSchedule3Data,
  parseSanctionRefParts,
  syncSchedule3FromFacilities,
} from './constants/moeFacilities';
import MoePreviewPane from './components/MoePreviewPane';
import MoeSavedDrawer from './components/MoeSavedDrawer';
import MoeTemplateManagerModal from './components/MoeTemplateManagerModal';
import useTableQueryState, { useBuilderUrlActions, useBuilderViewSync, useClampTablePage, useDebouncedSearchParam } from '../../hooks/useTableQueryState';
import './moe.css';

const { Title, Text } = Typography;
const { TextArea } = Input;

const SECTIONS = [
  { id: 'schedule1', num: 1, title: 'Schedule I – Deposit & Bank' },
  { id: 'schedule2', num: 2, title: 'Schedule II – Security Provider' },
  { id: 'schedule3', num: 3, title: 'Schedule III – Borrower & Facilities' },
  { id: 'schedule4', num: 4, title: 'Schedule IV – Title Documents' },
  { id: 'schedule5', num: 5, title: 'Schedule V – Property Details' },
  { id: 'schedule6', num: 6, title: 'Schedule VI – Existing Charges' },
  { id: 'clauses', num: 7, title: 'Legal Declarations & Clauses' },
  { id: 'execution', num: 8, title: 'Signatures & Execution' },
];

const CONDITIONAL_CLAUSES_META = [
  {
    id: 'sec180_companies_act',
    title: 'Section 180(1)(a) Companies Act, 2013 Resolution',
    clauseRef: 'Main Memorandum – Paragraph P[36]',
    condition: 'Applicable when Security Provider is a Company under the Companies Act, 2013.',
  },
  {
    id: 'sec281_income_tax',
    title: 'Section 281 Income-Tax Permission / Clearance',
    clauseRef: 'Schedule III – Authorizations & Clearances',
    condition: 'Applicable when Section 281 Income-tax permission / NOC is required or obtained.',
  },
  {
    id: 'authorized_person_deposit',
    title: 'Authorized Person / POA Deposit Declaration',
    clauseRef: 'Main Memorandum & Schedule II (Sr. No. 2 & 3)',
    condition: 'Applicable when title deeds are deposited by an authorized representative / POA holder.',
  },
];

function Field({ label, required, children }) {
  return (
    <div className="moe-field">
      <span className="moe-field-label" title={label}>
        <span>{label}</span>
        {required && <span className="req">*</span>}
      </span>
      {children}
    </div>
  );
}

function ImageUploadSlot({ label, value, onChange }) {
  const inputRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      message.error('Please upload a PNG or JPG image');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result || ''));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="moe-image-upload-box">
      <Text style={{ fontSize: 11.5, fontWeight: 600, color: '#334155' }}>{label}</Text>
      {value ? (
        <>
          <img src={value} alt={label} className="moe-image-preview" />
          <Space size={6}>
            <Button size="small" onClick={() => inputRef.current?.click()}>Replace</Button>
            <Button size="small" danger icon={<X size={12} />} onClick={() => onChange('')} />
          </Space>
        </>
      ) : (
        <Button size="small" icon={<Upload size={13} />} onClick={() => inputRef.current?.click()}>
          Upload Image
        </Button>
      )}
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleFile} />
    </div>
  );
}

function toDateVal(str) {
  if (!str) return null;
  const d = dayjs(str);
  return d.isValid() ? d : null;
}

function fromDateVal(d) {
  return d && dayjs(d).isValid() ? dayjs(d).format('YYYY-MM-DD') : '';
}

export default function MortgageFilingPage({ currentAccentColor }) {
  const accent = currentAccentColor || '#4f46e5';
  const { user } = useAuthStore();
  const canManageTemplates = ['ADMIN', 'SENIOR'].includes(user?.role);

  const [mode, setMode] = useState('dashboard'); // 'dashboard' (saved list) | 'builder'
  const [savedDocs, setSavedDocs] = useState([]);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const { enterBuilderInUrl, exitBuilderInUrl } = useBuilderUrlActions();

  const {
    page,
    pageSize,
    search: urlListSearch,
    filters: listFilters,
    setPage,
    setSearch: setUrlListSearch,
    setFilter: setListFilter,
    getPaginationProps,
  } = useTableQueryState({
    defaultPageSize: 10,
    defaultFilters: { status: 'ALL' },
  });

  const [listSearchInput, setListSearchInput, listSearch] = useDebouncedSearchParam(
    urlListSearch,
    setUrlListSearch,
    350
  );
  const listStatus = listFilters.status || 'ALL';

  useClampTablePage({
    page,
    pageSize,
    total: savedDocs.length,
    isLoading: dashboardLoading,
    setPage,
  });

  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [defaultFormData, setDefaultFormData] = useState(null);

  const [activeDocId, setActiveDocId] = useState(null);
  const [documentTitle, setDocumentTitle] = useState('');
  const [status, setStatus] = useState('DRAFT');
  const [humanVerified, setHumanVerified] = useState(false);
  const [formData, setFormData] = useState(null);
  const [isDirty, setIsDirty] = useState(false);

  const [activePanels, setActivePanels] = useState(['schedule1']);
  const [saving, setSaving] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewBuffer, setPreviewBuffer] = useState(null);

  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const previewTimerRef = useRef(null);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0] || null,
    [templates, selectedTemplateId]
  );

  const validation = useMemo(
    () => (formData ? validateMoeFormData(formData) : { isValid: false, errors: [], warnings: [], sectionCounts: {} }),
    [formData]
  );

  const totalFacilityAmount = useMemo(() => {
    if (!formData?.schedule3?.facilities) return 0;
    return formData.schedule3.facilities.reduce(
      (sum, f) => sum + (Number(String(f.facilityAmount || 0).replace(/[^0-9.-]/g, '')) || 0),
      0
    );
  }, [formData?.schedule3?.facilities]);

  const loadDashboardAndTemplates = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const params = {};
      if (listSearch.trim()) params.search = listSearch.trim();
      if (listStatus !== 'ALL') params.status = listStatus;
      const [docsRes, tplRes] = await Promise.all([fetchMoeDocuments(params), fetchMoeTemplates()]);
      setSavedDocs(docsRes.documents || []);
      const tpls = tplRes.templates || [];
      setTemplates(tpls);
      if (tpls[0]) setSelectedTemplateId((prev) => prev || tpls[0].id);
      if (tplRes.defaultFormData) setDefaultFormData(tplRes.defaultFormData);
    } catch {
      message.error('Failed to load Mortgage Filing data');
    } finally {
      setDashboardLoading(false);
    }
  }, [listSearch, listStatus]);

  useEffect(() => {
    loadDashboardAndTemplates();
  }, [loadDashboardAndTemplates]);

  const refreshPreview = useCallback(async (dataToRender, tplFile) => {
    if (!dataToRender) return;
    setPreviewLoading(true);
    try {
      const buf = await generateMoePreviewDocxBlob(dataToRender, tplFile);
      setPreviewBuffer(buf);
    } catch (err) {
      console.error('MOE preview error:', err);
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== 'builder' || !formData) return undefined;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      refreshPreview(formData, activeTemplate?.fileName);
    }, 650);
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, [mode, formData, activeTemplate?.fileName, refreshPreview]);

  const confirmDiscardIfDirty = (action) => {
    if (!isDirty) {
      action();
      return;
    }
    Modal.confirm({
      title: 'Unsaved Changes',
      content: 'You have unsaved changes in the current MOE document. Continue without saving?',
      okText: 'Discard & Continue',
      okButtonProps: { danger: true },
      onOk: action,
    });
  };

  const handleCreateNewMoe = () => {
    confirmDiscardIfDirty(() => {
      const fresh = JSON.parse(JSON.stringify(defaultFormData || {}));
      fresh.schedule3 = normalizeSchedule3Data(
        fresh.schedule3 || {},
        fresh.schedule1?.depositPlace || 'SURAT'
      );
      setActiveDocId(null);
      setDocumentTitle('');
      setStatus('DRAFT');
      setHumanVerified(false);
      setFormData(fresh);
      setIsDirty(false);
      setActivePanels(['schedule1']);
      setMode('builder');
      enterBuilderInUrl('');
      refreshPreview(fresh, activeTemplate?.fileName);
    });
  };

  const handleOpenDoc = useCallback(async (id, { syncUrl = true } = {}) => {
    try {
      const res = await fetchMoeDocument(id);
      const d = res.document;
      const normalizedFormData = {
        ...(d.formData || {}),
        schedule3: normalizeSchedule3Data(
          d.formData?.schedule3 || {},
          d.formData?.schedule1?.depositPlace || 'SURAT'
        ),
      };
      setActiveDocId(d.id);
      setSelectedTemplateId(d.templateId);
      setDocumentTitle(d.documentTitle || '');
      setStatus(d.status || 'DRAFT');
      setHumanVerified(Boolean(d.humanVerified));
      setFormData(normalizedFormData);
      setIsDirty(false);
      setActivePanels(['schedule1']);
      setMode('builder');
      if (syncUrl) enterBuilderInUrl(d.id);
      refreshPreview(normalizedFormData, d.template?.fileName);
    } catch {
      message.error('Failed to open MOE document');
    }
  }, [enterBuilderInUrl, refreshPreview]);

  useBuilderViewSync({
    mode,
    listModeValue: 'dashboard',
    onReturnToList: useCallback(() => setMode('dashboard'), []),
    onOpenFromUrl: useCallback((docId) => handleOpenDoc(docId, { syncUrl: false }), [handleOpenDoc]),
  });

  const handleSave = async (overrideStatus) => {
    if (!formData) return null;
    const targetStatus = overrideStatus || status;
    if (targetStatus === 'FINALIZED' && !humanVerified) {
      message.warning('Please confirm Advocate Verification before marking as Finalized.');
      return null;
    }
    setSaving(true);
    try {
      const payload = {
        templateId: selectedTemplateId,
        documentTitle: documentTitle.trim() || undefined,
        status: targetStatus,
        humanVerified,
        formData,
      };
      const res = activeDocId
        ? await updateMoeDocument(activeDocId, payload)
        : await createMoeDocument(payload);
      const saved = res.document;
      setActiveDocId(saved.id);
      setDocumentTitle(saved.documentTitle);
      setStatus(saved.status);
      setIsDirty(false);
      message.success(activeDocId ? 'MOE document saved' : 'MOE document created');
      loadDashboardAndTemplates();
      return saved;
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to save MOE document');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadDocx = async () => {
    setDownloadingDocx(true);
    try {
      const saved = await handleSave();
      if (!saved) return;
      await downloadMoeDocx(saved.id, saved.documentTitle);
      message.success('MOE DOCX downloaded');
    } catch {
      message.error('Failed to download MOE DOCX');
    } finally {
      setDownloadingDocx(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const saved = await handleSave();
      if (!saved) return;
      await downloadMoePdf(saved.id, saved.documentTitle);
      message.success('MOE PDF downloaded');
    } catch (err) {
      const msg = err?.response?.data?.error;
      message.warning(msg || 'PDF conversion unavailable. Use Print in Live Preview to save PDF.', 6);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const updateForm = (updater) => {
    setIsDirty(true);
    setFormData((prev) => updater(prev));
  };

  const updateSchedule = (key, patch) => {
    updateForm((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), ...patch },
    }));
  };

  const updateSecurityProviders = (updater) => {
    updateForm((prev) => {
      const prevSps = prev?.schedule2?.securityProviders || [];
      const nextSps = typeof updater === 'function' ? updater(prevSps) : updater;
      const prevBorrowers = prev?.schedule3?.borrowers || [];
      const nextBorrowers = syncBorrowersFromSecurityProviders(prevSps, nextSps, prevBorrowers);
      return {
        ...prev,
        schedule2: { ...(prev?.schedule2 || {}), securityProviders: nextSps },
        schedule3: { ...(prev?.schedule3 || {}), borrowers: nextBorrowers },
      };
    });
  };

  const handleAddFacility = (initialFacilityName = '') => {
    updateForm((prev) => {
      const place = prev?.schedule1?.depositPlace || 'SURAT';
      const s3Prev = normalizeSchedule3Data(prev?.schedule3 || {}, place);
      const newFacility = createUnifiedFacilityItem(initialFacilityName, place);
      return {
        ...prev,
        schedule3: syncSchedule3FromFacilities(s3Prev, [...s3Prev.facilities, newFacility], place),
      };
    });
  };

  const handleRemoveFacility = (facilityId) => {
    updateForm((prev) => {
      const place = prev?.schedule1?.depositPlace || 'SURAT';
      const s3Prev = normalizeSchedule3Data(prev?.schedule3 || {}, place);
      if (s3Prev.facilities.length <= 1) return prev;
      const nextFacilities = s3Prev.facilities.filter((f) => f.id !== facilityId);
      return {
        ...prev,
        schedule3: syncSchedule3FromFacilities(s3Prev, nextFacilities, place),
      };
    });
  };

  const handleSelectFacilityType = (facilityId, _selectedVal, option) => {
    const resolvedName = option?.facilityName || '';
    const refParts = parseSanctionRefParts('', resolvedName);
    updateForm((prev) => {
      const place = prev?.schedule1?.depositPlace || 'SURAT';
      const s3Prev = normalizeSchedule3Data(prev?.schedule3 || {}, place);
      const nextFacilities = s3Prev.facilities.map((fac) =>
        fac.id === facilityId
          ? {
              ...fac,
              facilityName: resolvedName,
              ...refParts,
              associatedSanctionLetter: refParts.sanctionRefNo,
            }
          : fac
      );
      return {
        ...prev,
        schedule3: syncSchedule3FromFacilities(s3Prev, nextFacilities, place),
      };
    });
  };

  const handleUpdateFacilityField = (facilityId, patch) => {
    const sanctionPartKeys = ['sanctionCode', 'sanctionNumberPrefix', 'sanctionNumber', 'sanctionBranch', 'yearSeparator', 'sanctionYear'];
    const touchesSanctionPart = sanctionPartKeys.some((k) => Object.prototype.hasOwnProperty.call(patch, k));

    updateForm((prev) => {
      const place = prev?.schedule1?.depositPlace || 'SURAT';
      const s3Prev = normalizeSchedule3Data(prev?.schedule3 || {}, place);
      const nextFacilities = s3Prev.facilities.map((fac) => {
        if (fac.id !== facilityId) return fac;
        const hasStructuredParts = fac.sanctionCode !== undefined || fac.sanctionYear !== undefined;
        const baseFac = hasStructuredParts
          ? fac
          : { ...fac, ...parseSanctionRefParts(fac.sanctionRefNo || '', fac.facilityName || '') };
        const merged = { ...baseFac, ...patch };

        if (touchesSanctionPart) {
          const rebuilt = buildSanctionRefNo(merged);
          merged.sanctionRefNo = rebuilt;
          merged.associatedSanctionLetter = rebuilt;
        } else if (Object.prototype.hasOwnProperty.call(patch, 'sanctionRefNo')) {
          merged.associatedSanctionLetter = merged.sanctionRefNo || '';
        }
        return merged;
      });

      return {
        ...prev,
        schedule3: syncSchedule3FromFacilities(s3Prev, nextFacilities, place),
      };
    });
  };

  const moveItem = (sectionKey, arrayKey, idx, dir) => {
    updateForm((prev) => {
      const arr = [...(prev[sectionKey]?.[arrayKey] || [])];
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return prev;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      const finalArr = arrayKey === 'titleDocuments'
        ? arr.map((it, i) => ({ ...it, serialNo: String(i + 1) }))
        : arr;
      if (sectionKey === 'schedule2' && arrayKey === 'securityProviders') {
        const nextBorrowers = syncBorrowersFromSecurityProviders(
          prev?.schedule2?.securityProviders || [],
          finalArr,
          prev?.schedule3?.borrowers || []
        );
        return {
          ...prev,
          schedule2: { ...prev.schedule2, securityProviders: finalArr },
          schedule3: { ...(prev?.schedule3 || {}), borrowers: nextBorrowers },
        };
      }
      return {
        ...prev,
        [sectionKey]: { ...prev[sectionKey], [arrayKey]: finalArr },
      };
    });
  };

  // ─── SAVED DOCUMENTS TABLE VIEW (DEFAULT) ──────────────────────────────────
  if (mode === 'dashboard') {
    return (
      <div className="moe-page">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: `linear-gradient(135deg, ${accent} 0%, ${accent}cc 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Landmark size={20} color="#fff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Title level={4} style={{ margin: 0, fontWeight: 700 }}>Mortgage Filing (MOE Builder)</Title>
                <Tag color="blue" style={{ borderRadius: 999, fontWeight: 600, fontSize: 12, padding: '2px 10px', margin: 0 }}>
                  ({savedDocs.length})
                </Tag>
              </div>
              {/* <Text type="secondary" style={{ fontSize: 12 }}>
                Memorandum of Agreement (First Time Deposit) — Saved Documents
              </Text> */}
            </div>
          </div>

          <Space wrap>
            {canManageTemplates && (
              <Button icon={<Settings size={14} />} onClick={() => setTemplateModalOpen(true)}>
                Template Management
              </Button>
            )}
            <Button type="primary" icon={<Plus size={15} />} onClick={handleCreateNewMoe}>
              Add New MOE
            </Button>
          </Space>
        </div>

        <Card bordered={false} style={{ borderRadius: 16, overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }} styles={{ body: { padding: 0 } }}>
          <div style={{ display: 'flex', gap: 10, padding: '14px 16px', flexWrap: 'wrap', borderBottom: '1px solid #f1f5f9' }}>
            <Input
              placeholder="Search title, security provider, borrower, bank..."
              prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
              value={listSearchInput}
              onChange={(e) => setListSearchInput(e.target.value)}
              style={{ flex: 1, minWidth: 240, padding: '4px 12px' }}
              allowClear
            />
            <Select
              value={listStatus}
              onChange={(val) => setListFilter('status', val || 'ALL')}
              style={{ width: 180 }}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'DRAFT', label: 'Draft' },
                { value: 'READY_FOR_REVIEW', label: 'Ready for Review' },
                { value: 'FINALIZED', label: 'Finalized' },
              ]}
            />
            <Button icon={<RefreshCw size={14} />} onClick={loadDashboardAndTemplates} loading={dashboardLoading}>
              Refresh
            </Button>
          </div>

          <Table
            className="modern-dashboard-table form-builder-list-table"
            rowKey="id"
            loading={dashboardLoading}
            dataSource={savedDocs}
            pagination={getPaginationProps({ showSizeChanger: true })}
            size="small"
            scroll={{ x: 'max-content', y: 'calc(100vh - 320px)' }}
            locale={{ emptyText: <Empty description="No MOE documents found. Click Add New MOE to create one." /> }}
            columns={[
              {
                title: 'Document Title',
                width: 280,
                dataIndex: 'documentTitle',
                render: (v, r) => (
                  <Button
                    type="link"
                    style={{ padding: 0, fontWeight: 600, height: 'auto', textAlign: 'left', whiteSpace: 'normal' }}
                    onClick={() => handleOpenDoc(r.id)}
                  >
                    {v}
                  </Button>
                ),
              },
              { title: 'Security Provider', dataIndex: 'securityProviderName', render: (v) => v || '—' },
              { title: 'Borrower', dataIndex: 'borrowerName', render: (v) => v || '—' },
              { title: 'Bank', dataIndex: 'bankName', render: (v) => v || '—' },
              {
                title: 'Deposit Date',
                dataIndex: 'depositDate',
                render: (d) => (d ? dayjs(d).format('DD/MM/YYYY') : '—'),
              },
              {
                title: 'Status',
                dataIndex: 'status',
                render: (s) => (
                  <Tag color={s === 'FINALIZED' ? 'success' : s === 'READY_FOR_REVIEW' ? 'processing' : 'default'}>
                    {s === 'FINALIZED' ? 'Finalized' : s === 'READY_FOR_REVIEW' ? 'Ready for Review' : 'Draft'}
                  </Tag>
                ),
              },
              {
                title: 'Actions',
                width: 180,
                render: (_, r) => (
                  <Space size={4}>
                    <Button size="small" icon={<Edit size={13} />} title="Edit" onClick={() => handleOpenDoc(r.id)} />
                    <Button
                      size="small"
                      icon={<Copy size={13} />}
                      title="Duplicate"
                      onClick={async () => {
                        try {
                          await duplicateMoeDocument(r.id);
                          message.success('MOE document duplicated');
                          loadDashboardAndTemplates();
                        } catch {
                          message.error('Failed to duplicate');
                        }
                      }}
                    />
                    <Button size="small" icon={<FileText size={13} />} title="Download DOCX" onClick={() => downloadMoeDocx(r.id, r.documentTitle)} />
                    <Popconfirm
                      title="Delete this MOE document?"
                      okButtonProps={{ danger: true }}
                      onConfirm={async () => {
                        try {
                          await deleteMoeDocument(r.id);
                          message.success('MOE document deleted');
                          loadDashboardAndTemplates();
                        } catch {
                          message.error('Failed to delete');
                        }
                      }}
                    >
                      <Button size="small" danger icon={<Trash2 size={13} />} title="Delete" />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </Card>

        <MoeTemplateManagerModal
          open={templateModalOpen}
          onClose={() => setTemplateModalOpen(false)}
          template={activeTemplate}
          onUpdated={loadDashboardAndTemplates}
        />
      </div>
    );
  }

  // ─── BUILDER VIEW ────────────────────────────────────────────────────────────
  const s1 = formData?.schedule1 || {};
  const s2 = formData?.schedule2 || {};
  const s3 = formData?.schedule3 || {};
  const s4 = formData?.schedule4 || {};
  const s5 = formData?.schedule5 || {};
  const s6 = formData?.schedule6 || {};
  const clauses = formData?.conditionalClauses || {};
  const exec = formData?.execution || {};

  const renderSectionContent = (sectionId) => {
    switch (sectionId) {
      case 'schedule1':
        return (
          <Row gutter={[12, 10]}>
            <Col xs={24} sm={12}>
              <Field label="Place of Deposit" required>
                <Input value={s1.depositPlace} onChange={(e) => updateSchedule('schedule1', { depositPlace: e.target.value })} placeholder="SURAT" />
              </Field>
            </Col>
            <Col xs={24} sm={12}>
              <Field label="Date of Deposit of Title Deeds" required>
                <DatePicker format={DATE_PICKER_FORMATS} style={{ width: '100%' }} value={toDateVal(s1.depositDate)} onChange={(d) => updateSchedule('schedule1', { depositDate: fromDateVal(d) })} />
              </Field>
            </Col>
            <Col xs={24} sm={12}>
              <Field label="Bank Name" required>
                <Input value={s1.bankName} onChange={(e) => updateSchedule('schedule1', { bankName: e.target.value })} />
              </Field>
            </Col>
            <Col xs={24} sm={12}>
              <Field label="Bank Short Name">
                <Input value={s1.bankShortName} onChange={(e) => updateSchedule('schedule1', { bankShortName: e.target.value })} />
              </Field>
            </Col>
            <Col xs={24}>
              <Field label="Bank Branch Address" required>
                <TextArea rows={2} value={s1.bankBranchAddress} onChange={(e) => updateSchedule('schedule1', { bankBranchAddress: e.target.value })} />
              </Field>
            </Col>
            <Col xs={24} sm={12}>
              <Field label="Authorized Bank Officer Name" required>
                <Input value={s1.authorizedOfficerName} onChange={(e) => updateSchedule('schedule1', { authorizedOfficerName: e.target.value })} placeholder="e.g. Mr. Pritesh Mahla" />
              </Field>
            </Col>
            <Col xs={24} sm={12}>
              <Field label="Authorized Officer Designation" required>
                <Input value={s1.authorizedOfficerDesignation} onChange={(e) => updateSchedule('schedule1', { authorizedOfficerDesignation: e.target.value })} placeholder="Manager" />
              </Field>
            </Col>
          </Row>
        );

      case 'schedule2': {
        const sps = s2.securityProviders || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {sps.map((sp, idx) => (
              <Card
                key={sp.id || idx}
                size="small"
                className="moe-subcard"
                title={`Security Provider (${idx + 1})`}
                extra={
                  <Space size={2}>
                    <Button size="small" icon={<ArrowUp size={12} />} disabled={idx === 0} onClick={() => moveItem('schedule2', 'securityProviders', idx, -1)} />
                    <Button size="small" icon={<ArrowDown size={12} />} disabled={idx === sps.length - 1} onClick={() => moveItem('schedule2', 'securityProviders', idx, 1)} />
                    {sps.length > 1 && (
                      <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => updateSecurityProviders((prevSps) => prevSps.filter((_, i) => i !== idx))} />
                    )}
                  </Space>
                }
              >
                <Row gutter={[12, 10]}>
                  <Col xs={24} sm={12}>
                    <Field label="Full Name" required>
                      <Input
                        value={sp.fullName}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSecurityProviders((prevSps) => prevSps.map((item, i) => (i === idx ? { ...item, fullName: val } : item)));
                        }}
                      />
                    </Field>
                  </Col>
                  <Col xs={12} sm={6}>
                    <Field label="Age">
                      <Input
                        value={sp.age}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSecurityProviders((prevSps) => prevSps.map((item, i) => (i === idx ? { ...item, age: val } : item)));
                        }}
                      />
                    </Field>
                  </Col>
                  <Col xs={12} sm={6}>
                    <Field label="Person Type">
                      <Select
                        style={{ width: '100%' }}
                        value={sp.personType}
                        onChange={(val) => {
                          updateSecurityProviders((prevSps) => prevSps.map((item, i) => (i === idx ? { ...item, personType: val } : item)));
                        }}
                        options={['Individual', 'Company', 'Partnership', 'Other'].map((v) => ({ value: v, label: v }))}
                      />
                    </Field>
                  </Col>
                  <Col xs={24}>
                    <Field label="Residential Address" required>
                      <TextArea
                        rows={2}
                        value={sp.residentialAddress}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSecurityProviders((prevSps) => prevSps.map((item, i) => (i === idx ? { ...item, residentialAddress: val } : item)));
                        }}
                      />
                    </Field>
                  </Col>
                </Row>
              </Card>
            ))}
            <Button
              type="dashed"
              icon={<Plus size={14} />}
              onClick={() => updateSecurityProviders((prevSps) => [
                ...prevSps,
                { id: `sp-${Date.now()}`, fullName: '', age: 'Adult', residentialAddress: prevSps[0]?.residentialAddress || '', personType: 'Individual' },
              ])}
            >
              Add Security Provider
            </Button>

            <div className="moe-subhead">Authorized Person Details</div>
            <Row gutter={[12, 10]}>
              <Col xs={24}>
                <Field label="Is another person authorized to deposit title deeds?">
                  <Radio.Group value={s2.hasAuthorizedPerson} onChange={(e) => updateSchedule('schedule2', { hasAuthorizedPerson: e.target.value })}>
                    <Radio value="No">No (NA)</Radio>
                    <Radio value="Yes">Yes</Radio>
                  </Radio.Group>
                </Field>
              </Col>
              {s2.hasAuthorizedPerson === 'Yes' && (
                <>
                  <Col xs={24} sm={12}>
                    <Field label="Authorized Person Name" required>
                      <Input value={s2.authorizedPersonName} onChange={(e) => updateSchedule('schedule2', { authorizedPersonName: e.target.value })} />
                    </Field>
                  </Col>
                  <Col xs={12} sm={6}>
                    <Field label="Age">
                      <Input value={s2.authorizedPersonAge} onChange={(e) => updateSchedule('schedule2', { authorizedPersonAge: e.target.value })} />
                    </Field>
                  </Col>
                  <Col xs={12} sm={6}>
                    <Field label="Authorization Type">
                      <Select
                        style={{ width: '100%' }}
                        value={s2.authorizationType}
                        onChange={(val) => updateSchedule('schedule2', { authorizationType: val })}
                        options={['Power of Attorney', 'Board Resolution', 'Partner Authority', 'Other'].map((v) => ({ value: v, label: v }))}
                      />
                    </Field>
                  </Col>
                  <Col xs={24}>
                    <Field label="Authorized Person Address">
                      <Input value={s2.authorizedPersonAddress} onChange={(e) => updateSchedule('schedule2', { authorizedPersonAddress: e.target.value })} />
                    </Field>
                  </Col>
                  <Col xs={12}>
                    <Field label="POA / Resolution No.">
                      <Input value={s2.poaNumber} onChange={(e) => updateSchedule('schedule2', { poaNumber: e.target.value })} />
                    </Field>
                  </Col>
                  <Col xs={12}>
                    <Field label="POA / Resolution Date">
                      <DatePicker format={DATE_PICKER_FORMATS} style={{ width: '100%' }} value={toDateVal(s2.poaDate)} onChange={(d) => updateSchedule('schedule2', { poaDate: fromDateVal(d) })} />
                    </Field>
                  </Col>
                </>
              )}
            </Row>
          </div>
        );
      }

      case 'schedule3': {
        const borrowers = s3.borrowers || [];
        const facilities = s3.facilities || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="moe-subhead" style={{ marginTop: 0 }}>A. Borrowers</div>
            {borrowers.map((br, idx) => (
              <Card
                key={br.id || idx}
                size="small"
                className="moe-subcard"
                title={`Borrower (${idx + 1})`}
                extra={borrowers.length > 1 && <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => updateSchedule('schedule3', { borrowers: borrowers.filter((_, i) => i !== idx) })} />}
              >
                <Row gutter={[12, 10]}>
                  <Col xs={24} sm={12}>
                    <Field label="Borrower Full Name" required>
                      <Input value={br.fullName} onChange={(e) => { const next = [...borrowers]; next[idx] = { ...next[idx], fullName: e.target.value, manuallyEdited: true }; updateSchedule('schedule3', { borrowers: next }); }} />
                    </Field>
                  </Col>
                  <Col xs={12} sm={6}>
                    <Field label="Age">
                      <Input value={br.age} onChange={(e) => { const next = [...borrowers]; next[idx] = { ...next[idx], age: e.target.value, manuallyEdited: true }; updateSchedule('schedule3', { borrowers: next }); }} />
                    </Field>
                  </Col>
                  <Col xs={12} sm={6}>
                    <Field label="Type">
                      <Select style={{ width: '100%' }} value={br.borrowerType} onChange={(val) => { const next = [...borrowers]; next[idx] = { ...next[idx], borrowerType: val, manuallyEdited: true }; updateSchedule('schedule3', { borrowers: next }); }} options={['Individual', 'Company', 'Partnership', 'Proprietorship'].map((v) => ({ value: v, label: v }))} />
                    </Field>
                  </Col>
                  <Col xs={24}>
                    <Field label="Residential Address">
                      <Input value={br.residentialAddress} onChange={(e) => { const next = [...borrowers]; next[idx] = { ...next[idx], residentialAddress: e.target.value, manuallyEdited: true }; updateSchedule('schedule3', { borrowers: next }); }} />
                    </Field>
                  </Col>
                  <Col xs={24}>
                    <Field label="Business / Registered Office Address">
                      <Input value={br.businessAddress} onChange={(e) => { const next = [...borrowers]; next[idx] = { ...next[idx], businessAddress: e.target.value }; updateSchedule('schedule3', { borrowers: next }); }} />
                    </Field>
                  </Col>
                </Row>
              </Card>
            ))}
            <Space wrap>
              <Button type="dashed" icon={<Plus size={14} />} onClick={() => updateSchedule('schedule3', { borrowers: [...borrowers, { id: `br-${Date.now()}`, fullName: '', age: 'Adult', residentialAddress: '', businessAddress: '', borrowerType: 'Individual', manuallyEdited: true }] })}>
                Add Borrower
              </Button>
              <Button
                size="small"
                icon={<Copy size={13} />}
                onClick={() => updateSchedule('schedule3', {
                  borrowers: syncBorrowersFromSecurityProviders(s2.securityProviders || [], s2.securityProviders || [], borrowers, { force: true }),
                })}
              >
                Copy from Security Providers
              </Button>
            </Space>

            <div className="moe-subhead">B. Facilities (Agreement, Sanction &amp; Amount) ({facilities.length})</div>
            {facilities.map((fac, idx) => {
              const hasStructuredParts = fac.sanctionCode !== undefined || fac.sanctionYear !== undefined;
              const refParts = hasStructuredParts
                ? {
                    sanctionCode: fac.sanctionCode || '',
                    sanctionNumberPrefix: fac.sanctionNumberPrefix || '',
                    sanctionNumber: fac.sanctionNumber || '',
                    sanctionBranch: fac.sanctionBranch || '',
                    yearSeparator: fac.yearSeparator || '/',
                    sanctionYear: fac.sanctionYear || '',
                    sanctionRefNo: fac.sanctionRefNo || buildSanctionRefNo(fac),
                  }
                : parseSanctionRefParts(fac.sanctionRefNo || '', fac.facilityName || '');
              const assembledSanctionNo = buildSanctionRefNo(refParts) || refParts.sanctionRefNo || '';

              return (
                <Card
                  key={fac.id || idx}
                  size="small"
                  className="moe-subcard"
                  title={`Facility #${idx + 1}${fac.facilityName ? ` — ${fac.facilityName}` : ''}`}
                  extra={
                    facilities.length > 1 && (
                      <Button
                        size="small"
                        danger
                        icon={<Trash2 size={12} />}
                        onClick={() => handleRemoveFacility(fac.id)}
                        title="Remove facility"
                      />
                    )
                  }
                >
                  <Row gutter={[12, 10]}>
                    <Col xs={24} sm={12}>
                      <Field label="Facility Agreement Type" required>
                        <Select
                          showSearch
                          optionFilterProp="label"
                          placeholder="Select Facility Agreement Type"
                          style={{ width: '100%' }}
                          value={getDropdownValueForFacility(fac.facilityName, assembledSanctionNo)}
                          options={buildFacilitySelectOptions(fac.facilityName)}
                          onChange={(val, option) => handleSelectFacilityType(fac.id, val, option)}
                        />
                      </Field>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Field label="Facility Agreement Date">
                        <DatePicker
                          format={DATE_PICKER_FORMATS}
                          style={{ width: '100%' }}
                          value={toDateVal(fac.executionDate)}
                          onChange={(d) => handleUpdateFacilityField(fac.id, { executionDate: fromDateVal(d) })}
                        />
                      </Field>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Field label="Facility Agreement Place">
                        <Input
                          value={fac.executionPlace || ''}
                          placeholder="e.g. SURAT"
                          onChange={(e) => handleUpdateFacilityField(fac.id, { executionPlace: e.target.value })}
                        />
                      </Field>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Field label="Sanction Date">
                        <DatePicker
                          format={DATE_PICKER_FORMATS}
                          style={{ width: '100%' }}
                          value={toDateVal(fac.sanctionDate)}
                          onChange={(d) => handleUpdateFacilityField(fac.id, { sanctionDate: fromDateVal(d) })}
                        />
                      </Field>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Field label="Sanction Year">
                        <Input
                          value={refParts.sanctionYear}
                          placeholder="e.g. 26-27 or 27-28"
                          onChange={(e) => handleUpdateFacilityField(fac.id, { sanctionYear: e.target.value })}
                        />
                      </Field>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Field label="Sanction Amount (₹)" required>
                        <Input
                          value={fac.facilityAmount || ''}
                          placeholder="e.g. 1455000"
                          onChange={(e) => handleUpdateFacilityField(fac.id, { facilityAmount: e.target.value })}
                        />
                      </Field>
                    </Col>
                    <Col xs={24}>
                      <Field label="Sanction No. (Editable segments separated by /)">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Input
                            value={refParts.sanctionCode}
                            placeholder="Scheme Code"
                            style={{ flex: '1.4 1 150px' }}
                            onChange={(e) => handleUpdateFacilityField(fac.id, { sanctionCode: e.target.value })}
                          />
                          <Text type="secondary" strong>/</Text>
                          <Input
                            addonBefore={refParts.sanctionNumberPrefix || undefined}
                            value={refParts.sanctionNumber}
                            placeholder="Number"
                            style={{ flex: '1.1 1 140px' }}
                            onChange={(e) => handleUpdateFacilityField(fac.id, { sanctionNumber: e.target.value })}
                          />
                          <Text type="secondary" strong>/</Text>
                          <Input
                            value={refParts.sanctionBranch}
                            placeholder="Branch / RAC"
                            style={{ flex: '1.2 1 140px' }}
                            onChange={(e) => handleUpdateFacilityField(fac.id, { sanctionBranch: e.target.value })}
                          />
                          <Text type="secondary" strong>/</Text>
                          <Input
                            value={refParts.sanctionYear}
                            placeholder="26-27"
                            style={{ flex: '0.6 1 82px', minWidth: 78 }}
                            onChange={(e) => handleUpdateFacilityField(fac.id, { sanctionYear: e.target.value })}
                          />
                        </div>
                        {assembledSanctionNo && (
                          <Text type="secondary" style={{ fontSize: 11.5, marginTop: 4, display: 'block' }}>
                            Assembled Sanction No.: <strong style={{ color: '#334155' }}>{assembledSanctionNo}</strong>
                          </Text>
                        )}
                      </Field>
                    </Col>
                    <Col xs={24}>
                      <Text type="secondary" style={{ fontSize: 11.5 }}>
                        In Words: <strong>{numberToIndianRupeesWords(fac.facilityAmount)}</strong>
                      </Text>
                    </Col>
                  </Row>
                </Card>
              );
            })}
            <Button type="dashed" icon={<Plus size={14} />} onClick={() => handleAddFacility('')}>
              Add Facility
            </Button>

            <div style={{ padding: '10px 14px', background: '#eef2ff', borderRadius: 10, border: '1px solid #c7d2fe' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text strong>Total Facility Amount</Text>
                <Text strong style={{ fontSize: 16, color: accent }}>₹ {formatIndianAmount(totalFacilityAmount)}/-</Text>
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>({numberToIndianRupeesWords(totalFacilityAmount)})</Text>
            </div>

            <div className="moe-subhead">C. Authorizations &amp; Ranking</div>
            <Row gutter={[12, 10]}>
              <Col xs={24} sm={12}>
                <Field label="Authorizations / Clearances Applicable?">
                  <Radio.Group value={s3.authorizationsApplicable} onChange={(e) => updateSchedule('schedule3', { authorizationsApplicable: e.target.value })}>
                    <Radio value="No">No (NA)</Radio>
                    <Radio value="Yes">Yes</Radio>
                  </Radio.Group>
                </Field>
              </Col>
              <Col xs={24} sm={12}>
                <Field label="Ranking of Security Interest">
                  <Select style={{ width: '100%' }} value={s3.rankingOfSecurityInterest} onChange={(v) => updateSchedule('schedule3', { rankingOfSecurityInterest: v })} options={['First', 'Second', 'Other'].map((v) => ({ value: v, label: v }))} />
                </Field>
              </Col>
              {s3.authorizationsApplicable === 'Yes' && (
                <Col xs={24}>
                  <Field label="Section 281 / NOC / Approvals Details">
                    <TextArea rows={2} value={s3.authorizationDescription} onChange={(e) => updateSchedule('schedule3', { authorizationDescription: e.target.value })} />
                  </Field>
                </Col>
              )}
            </Row>
          </div>
        );
      }

      case 'schedule4': {
        const docs = s4.titleDocuments || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {docs.map((td, idx) => {
              const docType = td.documentType || 'Registered Sale Deed';
              const isSimpleCert = ['NOC', 'NOC/NDC', 'No Due Certificate'].includes(docType);
              const isCancellation = docType === 'Cancellation of Lease Deed';
              const hasSubRegistrar = isCancellation || docType === 'Sale Deed (Sub Registrar)';
              const isSrNoType = docType === 'Registered Agreement to Sale' || docType === 'Correction Deed';
              const isNotarized = docType === 'Notarized Sale Agreement';
              const showOldFields = ['Registered Sale Deed', 'Sale Deed (Sub Registrar)', 'Registered Release Deed', 'Reconveyance Deed'].includes(docType);

              const updateDoc = (patch) => {
                const next = [...docs];
                next[idx] = { ...next[idx], ...patch };
                updateSchedule('schedule4', { titleDocuments: next });
              };

              const handleDocTypeChange = (nextType) => {
                const patch = { documentType: nextType };
                if (td.rrDetails === undefined || isDefaultRrValue(td.rrDetails)) {
                  patch.rrDetails = getDefaultRrForDocumentType(nextType);
                }
                if ((nextType === 'Cancellation of Lease Deed' || nextType === 'Sale Deed (Sub Registrar)') && !td.subRegistrarOffice) {
                  patch.subRegistrarOffice = 'Sub Registrar Surat';
                }
                updateDoc(patch);
              };

              const regLabel = isNotarized
                ? 'Serial No.'
                : isSrNoType
                  ? 'Sr. No.'
                  : docType === 'Registered Release Deed' || isCancellation
                    ? 'Registration No. (Optional)'
                    : 'Registration No.';

              const dateLabel = docType === 'Registered Release Deed' || isCancellation
                ? 'Document Date (Optional)'
                : 'Document Date';

              const executedByLabel = docType === 'NOC'
                ? 'NOC For (Bank / Institution)'
                : docType === 'NOC/NDC'
                  ? 'Issued By (Bank / Institution)'
                  : docType === 'No Due Certificate'
                    ? 'Issued By (Finance Company / Bank)'
                    : isCancellation
                      ? 'Executed From (First Party)'
                      : 'Executed By (Seller / Authority)';

              const executedInFavourLabel = isCancellation
                ? 'Executed To (Second Party)'
                : 'Executed In Favour Of (Buyer)';

              const previewSegments = buildTitleDocumentSegments(td);

              return (
                <Card
                  key={td.id || idx}
                  size="small"
                  className="moe-subcard"
                  title={`Document #${idx + 1} (${docType})`}
                  extra={
                    <Space size={2}>
                      <Button size="small" icon={<ArrowUp size={12} />} disabled={idx === 0} onClick={() => moveItem('schedule4', 'titleDocuments', idx, -1)} />
                      <Button size="small" icon={<ArrowDown size={12} />} disabled={idx === docs.length - 1} onClick={() => moveItem('schedule4', 'titleDocuments', idx, 1)} />
                      {docs.length > 1 && <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => updateSchedule('schedule4', { titleDocuments: docs.filter((_, i) => i !== idx).map((d, i) => ({ ...d, serialNo: String(i + 1) })) })} />}
                    </Space>
                  }
                >
                  <Row gutter={[12, 10]}>
                    <Col xs={24} sm={12}>
                      <Field label="Document Type">
                        <Select
                          showSearch
                          optionFilterProp="label"
                          style={{ width: '100%' }}
                          value={docType}
                          onChange={handleDocTypeChange}
                          options={TITLE_DOCUMENT_TYPES.map((v) => ({ value: v, label: v }))}
                        />
                      </Field>
                    </Col>

                    {docType !== 'NOC/NDC' && (
                      <Col xs={24} sm={12}>
                        <Field label="Original / Certified Copy">
                          <Select
                            style={{ width: '100%' }}
                            value={td.copyType || 'Original'}
                            onChange={(v) => updateDoc({ copyType: v })}
                            options={['Original', 'Certified Copy'].map((v) => ({ value: v, label: v }))}
                          />
                        </Field>
                      </Col>
                    )}

                    {isSimpleCert ? (
                      <>
                        <Col xs={24} sm={docType === 'NOC/NDC' ? 12 : 12}>
                          <Field label={executedByLabel}>
                            <Input
                              value={td.executedBy || ''}
                              placeholder={
                                docType === 'NOC'
                                  ? 'e.g. PNB Housing Finance Limited'
                                  : docType === 'NOC/NDC'
                                    ? 'e.g. Bank of Baroda'
                                    : 'e.g. Home First Finance Company India Limited'
                              }
                              onChange={(e) => updateDoc({ executedBy: e.target.value })}
                            />
                          </Field>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Field label="Remarks (Optional)">
                            <Input
                              value={td.remarks || ''}
                              placeholder="Optional remarks"
                              onChange={(e) => updateDoc({ remarks: e.target.value })}
                            />
                          </Field>
                        </Col>
                      </>
                    ) : (
                      <>
                        {hasSubRegistrar && (
                          <Col xs={24} sm={12}>
                            <Field label="Sub Registrar Office">
                              <Input
                                value={td.subRegistrarOffice ?? 'Sub Registrar Surat'}
                                placeholder="e.g. Sub Registrar Surat"
                                onChange={(e) => updateDoc({ subRegistrarOffice: e.target.value })}
                              />
                            </Field>
                          </Col>
                        )}
                        <Col xs={12}>
                          <Field label={regLabel}>
                            <Input
                              value={td.registrationNo || ''}
                              placeholder={isNotarized ? 'e.g. 365' : 'e.g. 12666'}
                              onChange={(e) => updateDoc({ registrationNo: e.target.value })}
                            />
                          </Field>
                        </Col>
                        <Col xs={12}>
                          <Field label={dateLabel}>
                            <Input
                              value={td.documentDate || ''}
                              placeholder="DD-MM-YYYY or DD.MM.YYYY"
                              onChange={(e) => updateDoc({ documentDate: e.target.value })}
                            />
                          </Field>
                        </Col>
                        {showOldFields && (
                          <>
                            <Col xs={12}>
                              <Field label="Old Reg. No. (Optional)">
                                <Input value={td.oldRegistrationNo || ''} onChange={(e) => updateDoc({ oldRegistrationNo: e.target.value })} />
                              </Field>
                            </Col>
                            <Col xs={12}>
                              <Field label="Old Date (Optional)">
                                <Input value={td.oldDocumentDate || ''} onChange={(e) => updateDoc({ oldDocumentDate: e.target.value })} />
                              </Field>
                            </Col>
                          </>
                        )}
                        <Col xs={24} sm={12}>
                          <Field label={executedByLabel}>
                            <Input value={td.executedBy || ''} onChange={(e) => updateDoc({ executedBy: e.target.value })} />
                          </Field>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Field label={executedInFavourLabel}>
                            <Input value={td.executedInFavourOf || ''} onChange={(e) => updateDoc({ executedInFavourOf: e.target.value })} />
                          </Field>
                        </Col>
                        {docType !== 'Power of Attorney' && !isCancellation && (
                          <Col xs={12}>
                            <Field label="POA Holder (Optional)">
                              <Input value={td.poaHolder || ''} onChange={(e) => updateDoc({ poaHolder: e.target.value })} />
                            </Field>
                          </Col>
                        )}
                        <Col xs={12}>
                          <Field label="RR Details">
                            <Input
                              value={td.rrDetails ?? getDefaultRrForDocumentType(docType)}
                              placeholder="e.g. alongwith its RR / along with RR and Index"
                              onChange={(e) => updateDoc({ rrDetails: e.target.value })}
                            />
                          </Field>
                        </Col>
                        {docType === 'Other' && (
                          <Col xs={24}>
                            <Field label="Custom Description / Remarks">
                              <Input value={td.remarks || ''} onChange={(e) => updateDoc({ remarks: e.target.value })} />
                            </Field>
                          </Col>
                        )}
                      </>
                    )}

                    <Col xs={24}>
                      <div style={{ padding: '8px 10px', background: '#f8fafc', borderRadius: 8, fontSize: 12, color: '#334155', lineHeight: 1.5 }}>
                        <span style={{ fontWeight: 700, color: '#475569' }}>Preview: </span>
                        {previewSegments.map((seg, sIdx) =>
                          seg.bold ? <strong key={sIdx}>{seg.text}</strong> : <span key={sIdx}>{seg.text}</span>
                        )}
                      </div>
                    </Col>
                  </Row>
                </Card>
              );
            })}
            <Button
              type="dashed"
              icon={<Plus size={14} />}
              onClick={() => updateSchedule('schedule4', {
                titleDocuments: [...docs, { id: `td-${Date.now()}`, serialNo: String(docs.length + 1), documentType: 'Registered Sale Deed', copyType: 'Original', rrDetails: 'alongwith its RR' }],
              })}
            >
              Add Title Document
            </Button>
          </div>
        );
      }

      case 'schedule5': {
        const props = s5.properties || [];
        const showStructuredPropertyFields = false;
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {props.map((prop, idx) => (
              <Card
                key={prop.id || idx}
                size="small"
                className="moe-subcard"
                title={`Immovable Property #${idx + 1}`}
                extra={props.length > 1 && <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => updateSchedule('schedule5', { properties: props.filter((_, i) => i !== idx) })} />}
              >
                <Row gutter={[12, 10]}>
                  {showStructuredPropertyFields && (
                    <>
                      <Col xs={24} sm={12}><Field label="Property Type"><Input value={prop.propertyType} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], propertyType: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={24} sm={12}><Field label="Plot / House / Flat No."><Input value={prop.plotNo} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], plotNo: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={24}><Field label="Society / Building Name"><Input value={prop.societyBuildingName} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], societyBuildingName: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={12}><Field label="Land Area (N.A.)"><Input value={prop.landArea} placeholder="e.g. 29,138 Sq. Mts." onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], landArea: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={12}><Field label="Property Area"><Input value={prop.propertyArea} placeholder="e.g. 58.40" onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], propertyArea: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={12}><Field label="Revenue Survey No."><Input value={prop.revenueSurveyNo} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], revenueSurveyNo: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={12}><Field label="Block No."><Input value={prop.blockNo} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], blockNo: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={8}><Field label="Village / Moje"><Input value={prop.villageMoje} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], villageMoje: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={8}><Field label="Taluka"><Input value={prop.talukaSubDistrict} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], talukaSubDistrict: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                      <Col xs={8}><Field label="District"><Input value={prop.district} onChange={(e) => { const next = [...props]; next[idx] = { ...next[idx], district: e.target.value }; updateSchedule('schedule5', { properties: next }); }} /></Field></Col>
                    </>
                  )}

                  <Col xs={24}>
                    <LegalTranslateField
                      label="Complete Property Description"
                      accentColor={accent}
                      sourceValue={prop.sourcePropertySchedule || ''}
                      onSourceChange={(val) => {
                        const next = [...props];
                        next[idx] = { ...next[idx], sourcePropertySchedule: val };
                        updateSchedule('schedule5', { properties: next });
                      }}
                      value={prop.completePropertyDescription || ''}
                      onChange={(val) => {
                        const next = [...props];
                        next[idx] = {
                          ...next[idx],
                          manualDescriptionOverride: true,
                          completePropertyDescription: val,
                        };
                        updateSchedule('schedule5', { properties: next });
                      }}
                    />
                  </Col>

                  <Col xs={24}><div className="moe-subhead">Boundaries</div></Col>
                  {['east', 'west', 'north', 'south'].map((dir) => (
                    <Col xs={12} key={dir}>
                      <Field label={dir.charAt(0).toUpperCase() + dir.slice(1)} required>
                        <Input
                          value={prop.boundaries?.[dir]}
                          onChange={(e) => {
                            const next = [...props];
                            next[idx] = { ...next[idx], boundaries: { ...(next[idx].boundaries || {}), [dir]: e.target.value } };
                            updateSchedule('schedule5', { properties: next });
                          }}
                        />
                      </Field>
                    </Col>
                  ))}
                </Row>
              </Card>
            ))}
            <Button type="dashed" icon={<Plus size={14} />} onClick={() => updateSchedule('schedule5', { properties: [...props, { id: `prop-${Date.now()}`, propertyType: 'residential house property', boundaries: {} }] })}>
              Add Property
            </Button>
          </div>
        );
      }

      case 'schedule6': {
        const charges = s6.existingCharges || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label="Schedule VI – Existing Charges / Security Interest">
              <Radio.Group value={s6.hasExistingCharges} onChange={(e) => updateSchedule('schedule6', { hasExistingCharges: e.target.value })}>
                <Radio value="NIL">NIL (No Existing Charges)</Radio>
                <Radio value="EXISTING">Existing Charges Available</Radio>
              </Radio.Group>
            </Field>
            {s6.hasExistingCharges === 'EXISTING' && (
              <>
                {charges.map((ch, idx) => (
                  <Card key={ch.id || idx} size="small" className="moe-subcard" title={`Charge #${idx + 1}`} extra={<Button size="small" danger icon={<Trash2 size={12} />} onClick={() => updateSchedule('schedule6', { existingCharges: charges.filter((_, i) => i !== idx) })} />}>
                    <Row gutter={[12, 10]}>
                      <Col xs={24} sm={12}><Field label="Charge Holder Name"><Input value={ch.chargeHolderName} onChange={(e) => { const next = [...charges]; next[idx] = { ...next[idx], chargeHolderName: e.target.value }; updateSchedule('schedule6', { existingCharges: next }); }} /></Field></Col>
                      <Col xs={24} sm={12}><Field label="Nature of Charge"><Input value={ch.natureOfCharge} onChange={(e) => { const next = [...charges]; next[idx] = { ...next[idx], natureOfCharge: e.target.value }; updateSchedule('schedule6', { existingCharges: next }); }} /></Field></Col>
                      <Col xs={12}><Field label="Registration No."><Input value={ch.registrationNo} onChange={(e) => { const next = [...charges]; next[idx] = { ...next[idx], registrationNo: e.target.value }; updateSchedule('schedule6', { existingCharges: next }); }} /></Field></Col>
                      <Col xs={12}><Field label="Registration Date"><DatePicker format={DATE_PICKER_FORMATS} style={{ width: '100%' }} value={toDateVal(ch.registrationDate)} onChange={(d) => { const next = [...charges]; next[idx] = { ...next[idx], registrationDate: fromDateVal(d) }; updateSchedule('schedule6', { existingCharges: next }); }} /></Field></Col>
                      <Col xs={24}><Field label="Outstanding / Other Details"><Input value={ch.outstandingDetails} onChange={(e) => { const next = [...charges]; next[idx] = { ...next[idx], outstandingDetails: e.target.value }; updateSchedule('schedule6', { existingCharges: next }); }} /></Field></Col>
                    </Row>
                  </Card>
                ))}
                <Button type="dashed" icon={<Plus size={14} />} onClick={() => updateSchedule('schedule6', { existingCharges: [...charges, { id: `ch-${Date.now()}` }] })}>
                  Add Existing Charge
                </Button>
              </>
            )}
          </div>
        );
      }

      case 'clauses':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {CONDITIONAL_CLAUSES_META.map((c) => (
              <Card key={c.id} size="small" className="moe-subcard" title={c.title}>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
                  <strong>Reference:</strong> {c.clauseRef}<br />
                  <strong>Condition:</strong> {c.condition}
                </div>
                <Radio.Group
                  value={clauses[c.id] || 'NOT_APPLICABLE'}
                  onChange={(e) => updateSchedule('conditionalClauses', { [c.id]: e.target.value })}
                >
                  <Radio value="APPLICABLE">Applicable (Include)</Radio>
                  <Radio value="NOT_APPLICABLE">Not Applicable</Radio>
                  <Radio value="UNCERTAIN">Uncertain – Flag for Advocate Review</Radio>
                </Radio.Group>
              </Card>
            ))}
          </div>
        );

      case 'execution': {
        const sps = s2.securityProviders || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Row gutter={[12, 10]}>
              <Col xs={24} sm={12}>
                <Field label="Execution Date (defaults to Deposit Date)">
                  <DatePicker format={DATE_PICKER_FORMATS} style={{ width: '100%' }} value={toDateVal(exec.executionDate || s1.depositDate)} onChange={(d) => updateSchedule('execution', { executionDate: fromDateVal(d) })} />
                </Field>
              </Col>
            </Row>

            <div className="moe-subhead">Security Provider Photos, Signatures &amp; Thumb Impressions</div>
            {sps.map((sp, idx) => (
              <Card key={sp.id || idx} size="small" className="moe-subcard" title={`(${idx + 1}) ${sp.fullName || 'Security Provider'}`}>
                <Row gutter={[10, 10]}>
                  <Col xs={24} sm={8}>
                    <ImageUploadSlot
                      label="Photograph"
                      value={sp.photoImage}
                      onChange={(val) => { const next = [...sps]; next[idx] = { ...next[idx], photoImage: val }; updateSchedule('schedule2', { securityProviders: next }); }}
                    />
                  </Col>
                  <Col xs={24} sm={8}>
                    <ImageUploadSlot
                      label="Thumb Impression"
                      value={sp.thumbImage}
                      onChange={(val) => { const next = [...sps]; next[idx] = { ...next[idx], thumbImage: val }; updateSchedule('schedule2', { securityProviders: next }); }}
                    />
                  </Col>
                  <Col xs={24} sm={8}>
                    <ImageUploadSlot
                      label="Signature"
                      value={sp.signatureImage}
                      onChange={(val) => { const next = [...sps]; next[idx] = { ...next[idx], signatureImage: val }; updateSchedule('schedule2', { securityProviders: next }); }}
                    />
                  </Col>
                </Row>
              </Card>
            ))}

            <div className="moe-subhead">Authorized Bank Officer ({s1.authorizedOfficerName || 'Bank Officer'})</div>
            <Row gutter={[10, 10]}>
              <Col xs={12}>
                <ImageUploadSlot
                  label="Bank Officer Photograph"
                  value={exec.bankOfficerPhotoImage}
                  onChange={(val) => updateSchedule('execution', { bankOfficerPhotoImage: val })}
                />
              </Col>
              <Col xs={12}>
                <ImageUploadSlot
                  label="Bank Officer Signature"
                  value={exec.bankOfficerSignatureImage}
                  onChange={(val) => updateSchedule('execution', { bankOfficerSignatureImage: val })}
                />
              </Col>
            </Row>
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="moe-page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Button icon={<ArrowLeft size={15} />} onClick={() => confirmDiscardIfDirty(() => { setMode('dashboard'); exitBuilderInUrl(); })} />
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
              {documentTitle || 'New Mortgage Filing (MOE)'}
            </Title>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {activeTemplate?.name || 'Registered MOE – First Time Deposit'}
            </Text>
          </div>
        </div>

        <Space size={8} wrap>
          <Button icon={<FolderOpen size={14} />} onClick={() => setSavedDrawerOpen(true)}>Saved MOEs</Button>
          <Button icon={<Save size={14} style={{ color: accent }} />} loading={saving} onClick={() => handleSave()}>
            Save Draft
          </Button>
          <Button type="primary" icon={<FileText size={14} />} loading={downloadingDocx} onClick={handleDownloadDocx}>
            Download DOCX
          </Button>
          <Button icon={<FileDown size={14} />} loading={downloadingPdf} onClick={handleDownloadPdf}>
            Download PDF
          </Button>
        </Space>
      </div>

      {/* Metadata Strip */}
      <Row gutter={[12, 8]} align="bottom">
        <Col xs={24} md={8}>
          <Field label="Document Title">
            <Input value={documentTitle} onChange={(e) => { setIsDirty(true); setDocumentTitle(e.target.value); }} placeholder="Auto-generated from Security Provider & Bank" />
          </Field>
        </Col>
        <Col xs={24} md={7}>
          <Field label="MOE Template">
            <Select style={{ width: '100%' }} value={selectedTemplateId} onChange={setSelectedTemplateId} options={templates.map((t) => ({ value: t.id, label: `${t.name} (v${t.version})` }))} />
          </Field>
        </Col>
        <Col xs={12} md={4}>
          <Field label="Status">
            <Select
              style={{ width: '100%' }}
              value={status}
              onChange={(v) => { setIsDirty(true); setStatus(v); }}
              options={[
                { value: 'DRAFT', label: 'Draft' },
                { value: 'READY_FOR_REVIEW', label: 'Ready for Review' },
                { value: 'FINALIZED', label: 'Finalized', disabled: !humanVerified },
              ]}
            />
          </Field>
        </Col>
        <Col xs={12} md={5}>
          <div style={{ height: 36, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Checkbox checked={humanVerified} onChange={(e) => { setIsDirty(true); setHumanVerified(e.target.checked); }}>
              <Text style={{ fontSize: 12, fontWeight: 600 }}>Verified</Text>
            </Checkbox>
            {validation.errors.length > 0 && <Tag color="error" style={{ margin: 0 }}>{validation.errors.length} Missing</Tag>}
            {validation.warnings.length > 0 && <Tag color="warning" style={{ margin: 0 }}>{validation.warnings.length} Review</Tag>}
            {validation.errors.length === 0 && validation.warnings.length === 0 && <Tag color="success" style={{ margin: 0 }}>Ready</Tag>}
          </div>
        </Col>
      </Row>

      {/* 2-Panel Builder Shell: Accordion Form | Live Preview */}
      <div className="moe-builder-shell">
        <div className="moe-form-pane">
          <Collapse
            className="moe-collapse"
            accordion
            activeKey={activePanels}
            onChange={setActivePanels}
            items={SECTIONS.map((sec) => {
              const counts = validation.sectionCounts[sec.id];
              return {
                key: sec.id,
                label: (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <Text strong>{sec.num}. {sec.title}</Text>
                    {counts?.errors > 0 ? (
                      <Badge count={counts.errors} size="small" style={{ backgroundColor: '#dc2626' }} />
                    ) : counts?.warnings > 0 ? (
                      <Badge count={counts.warnings} size="small" style={{ backgroundColor: '#d97706' }} />
                    ) : (
                      <CheckCircle2 size={14} color="#16a34a" />
                    )}
                  </div>
                ),
                children: renderSectionContent(sec.id),
              };
            })}
          />
        </div>

        <div className="moe-preview-pane">
          <MoePreviewPane
            docxBuffer={previewBuffer}
            loading={previewLoading}
            formData={formData}
            onRefresh={() => refreshPreview(formData, activeTemplate?.fileName)}
          />
        </div>
      </div>

      <MoeSavedDrawer
        open={savedDrawerOpen}
        onClose={() => setSavedDrawerOpen(false)}
        onSelectDoc={(id) => confirmDiscardIfDirty(() => handleOpenDoc(id))}
        onCreateNew={handleCreateNewMoe}
        onChanged={loadDashboardAndTemplates}
      />
    </div>
  );
}
