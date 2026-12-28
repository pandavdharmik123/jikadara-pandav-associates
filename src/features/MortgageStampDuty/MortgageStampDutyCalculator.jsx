import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import useTableQueryState, { useBuilderUrlActions, useBuilderViewSync, useClampTablePage } from '../../hooks/useTableQueryState';
import { Card, Col, Row, Typography, InputNumber, Divider, Space, Input, Button, message, Tag, DatePicker, Table, Popconfirm, Modal, Tooltip } from 'antd';
import { IndicTransliterate } from "@ai4bharat/indic-transliterate";
import { ArrowLeft, Calculator, Copy, Edit3, FileText, Plus, RefreshCw, Save, Search, FolderOpen, RotateCcw, Cloud, Percent, Trash2 } from 'lucide-react';
import dayjs from 'dayjs';
import { DASH_DATE_PICKER_FORMATS } from '../../utils/datePickerFormats';
import api from '../../services/api';
import SaveMortgageModal from './components/SaveMortgageModal';
import SavedMortgageModal from './components/SavedMortgageModal';

const { Title, Text } = Typography;

// Business rates from the reference sheet
const DUTY_RATE = 0.0035;      // Vaparva Parta Duty = Loan Amount × 0.35%
const PENALTY_RATE = 0.02;     // Monthly Penalty = Vaparva Duty × 2%
const FIVE_DANA_MULTIPLIER = 5; // 5 Gana Stamp Duty (with penalty) = Vaparva Duty × 5
const DEFAULT_VAKIL_FEE = 2500;

export default function MortgageStampDutyCalculator({ currentAccentColor }) {
  const accent = currentAccentColor || '#4f46e5';

  // --- Database Persistence State & Initial Data ---
  const initialData = React.useRef((() => {
    try {
      const saved = localStorage.getItem('mortgage_active_data');
      if (saved) return JSON.parse(saved);
    } catch (_) { }
    return {};
  })()).current;

  const [activeCalculationId, setActiveCalculationId] = useState(() => {
    return localStorage.getItem('mortgage_active_id') || null;
  });
  const [activeCalculationTitle, setActiveCalculationTitle] = useState(() => {
    return localStorage.getItem('mortgage_active_title') || '';
  });
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [savedModalVisible, setSavedModalVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // List-first workflow state
  const [viewMode, setViewMode] = useState('list');
  const [savedList, setSavedList] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const skipNextDirtyRef = useRef(true);

  const { enterBuilderInUrl, exitBuilderInUrl } = useBuilderUrlActions();

  const {
    page,
    pageSize,
    search: listSearch,
    setPage,
    setSearch: setListSearch,
    getPaginationProps,
  } = useTableQueryState({ defaultPageSize: 10 });

  const filteredList = useMemo(() => {
    return savedList.filter((item) => {
      if (!listSearch.trim()) return true;
      const q = listSearch.toLowerCase().trim();
      return (
        (item.title || '').toLowerCase().includes(q) ||
        (item.clientName || '').toLowerCase().includes(q) ||
        (item.propertyDetails || '').toLowerCase().includes(q)
      );
    });
  }, [savedList, listSearch]);

  useClampTablePage({
    page,
    pageSize,
    total: filteredList.length,
    isLoading: listLoading,
    setPage,
  });

  const fetchSavedList = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await api.get('/mortgageStampDuty');
      setSavedList(res.data?.calculations || []);
    } catch (err) {
      console.error('Could not fetch mortgage calculations:', err);
      message.error('Failed to load Mortgage Stamp Duty calculations');
      setSavedList([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedList();
  }, [fetchSavedList]);

  // --- Inputs ---
  const [oldPartyName, setOldPartyName] = useState(initialData.oldPartyName ?? '');
  const [propertyDetails, setPropertyDetails] = useState(initialData.propertyDetails ?? '');
  const [loanAmount, setLoanAmount] = useState(initialData.loanAmount ?? 100000);
  const [sanctionDate, setSanctionDate] = useState(initialData.sanctionDate ?? null);
  const [vakilFee, setVakilFee] = useState(initialData.vakilFee ?? DEFAULT_VAKIL_FEE);

  // --- Computed values ---
  const vaparvaDuty = (Number(loanAmount) || 0) * DUTY_RATE;
  const monthlyPenalty = vaparvaDuty * PENALTY_RATE;
  const monthsElapsed = (() => {
    if (!sanctionDate) return 0;
    const start = dayjs(sanctionDate).startOf('day');
    const now = dayjs().startOf('day');
    if (!start.isValid() || start.isAfter(now)) return 0;
    let months = now.diff(start, 'month');
    // Count a partial month as a full month (matches the sheet's month count)
    if (start.add(months, 'month').isBefore(now)) months += 1;
    return months;
  })();
  const totalMonthlyPenalty = monthlyPenalty * monthsElapsed;
  const totalMortgageStampDuty = vaparvaDuty + totalMonthlyPenalty;
  const fiveDanaDuty = vaparvaDuty * FIVE_DANA_MULTIPLIER;
  const grandTotal = fiveDanaDuty + (Number(vakilFee) || 0);
  const grandTotalWithStampDuty = totalMortgageStampDuty + (Number(vakilFee) || 0);

  const formatMoney = (val) => {
    if (val === null || val === undefined || isNaN(Number(val))) return '0';
    return Math.round(Number(val)).toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  };

  // --- Autosave active calculation state to localStorage ---
  const payload = {
    oldPartyName,
    propertyDetails,
    loanAmount,
    sanctionDate,
    vakilFee,
    monthsElapsed,
    grandTotal
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('mortgage_active_data', JSON.stringify(payload));
      } catch (_) { /* storage full — ignore */ }
    }, 400);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    if (viewMode !== 'builder') return;
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }
    setIsDirty(true);
  }, [oldPartyName, propertyDetails, loanAmount, sanctionDate, vakilFee, viewMode]);

  // --- Calculation management ---
  const handleNewCalculation = () => {
    setOldPartyName('');
    setPropertyDetails('');
    setLoanAmount(100000);
    setSanctionDate(null);
    setVakilFee(DEFAULT_VAKIL_FEE);
    setActiveCalculationId(null);
    setActiveCalculationTitle('');
    localStorage.removeItem('mortgage_active_data');
    localStorage.removeItem('mortgage_active_id');
    localStorage.removeItem('mortgage_active_title');
    message.success('Started a new Mortgage calculation');
  };

  const handleSaveCalculation = async ({ title, saveAsNew = false }) => {
    setIsSaving(true);
    try {
      const payloadSnapshot = {
        oldPartyName,
        propertyDetails,
        loanAmount,
        sanctionDate,
        vakilFee,
        vaparvaDuty,
        monthlyPenalty,
        monthsElapsed,
        totalMonthlyPenalty,
        fiveDanaDuty,
        grandTotal,
        savedAt: new Date().toISOString()
      };

      let res;
      if (activeCalculationId && !activeCalculationId.startsWith('draft-') && !saveAsNew) {
        res = await api.put(`/mortgageStampDuty/${activeCalculationId}`, {
          title,
          clientName: oldPartyName,
          propertyDetails,
          loanAmount,
          sanctionDate,
          vakilFee,
          grandTotal,
          calculationData: payloadSnapshot
        });
      } else {
        res = await api.post('/mortgageStampDuty', {
          title,
          clientName: oldPartyName,
          propertyDetails,
          loanAmount,
          sanctionDate,
          vakilFee,
          grandTotal,
          calculationData: payloadSnapshot
        });
      }

      const saved = res.data?.calculation;
      if (saved) {
        setActiveCalculationId(saved.id);
        setActiveCalculationTitle(saved.title);
        localStorage.setItem('mortgage_active_id', saved.id);
        localStorage.setItem('mortgage_active_title', saved.title);
      }

      message.success(
        activeCalculationId && !saveAsNew
          ? 'Calculation updated successfully'
          : 'Calculation saved to database'
      );
      setIsDirty(false);
      setSaveModalVisible(false);
    } catch (err) {
      console.error(err);
      message.error('Failed to save calculation');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadCalculation = (calcData, title, id) => {
    if (!calcData) return;
    setOldPartyName(calcData.oldPartyName || '');
    setPropertyDetails(calcData.propertyDetails || '');
    setLoanAmount(calcData.loanAmount ?? 0);
    setSanctionDate(calcData.sanctionDate || null);
    setVakilFee(calcData.vakilFee ?? DEFAULT_VAKIL_FEE);
    setActiveCalculationId(id || null);
    setActiveCalculationTitle(title || '');
    localStorage.setItem('mortgage_active_id', id || '');
    localStorage.setItem('mortgage_active_title', title || '');
    skipNextDirtyRef.current = true;
    setIsDirty(false);
  };

  const handleNewDocument = () => {
    setOldPartyName('');
    setPropertyDetails('');
    setLoanAmount(0);
    setSanctionDate(null);
    setVakilFee(0);
    setActiveCalculationId(null);
    setActiveCalculationTitle('');
    localStorage.removeItem('mortgage_active_data');
    localStorage.removeItem('mortgage_active_id');
    localStorage.removeItem('mortgage_active_title');
    skipNextDirtyRef.current = true;
    setIsDirty(false);
    setViewMode('builder');
    enterBuilderInUrl('');
  };

  const handleEditDocument = useCallback(async (record, { syncUrl = true } = {}) => {
    try {
      let calcData = record.calculationData;
      let calcTitle = record.title;
      if (!calcData) {
        const res = await api.get(`/mortgageStampDuty/${record.id}`);
        calcData = res.data?.calculation?.calculationData;
        calcTitle = calcTitle || res.data?.calculation?.title;
      }
      if (calcData) {
        handleLoadCalculation(calcData, calcTitle, record.id);
        setViewMode('builder');
        if (syncUrl) enterBuilderInUrl(record.id);
      } else {
        message.error('Calculation data not found');
      }
    } catch (err) {
      console.error(err);
      message.error('Failed to load calculation');
    }
  }, [enterBuilderInUrl]);

  useBuilderViewSync({
    mode: viewMode,
    listModeValue: 'list',
    onReturnToList: useCallback(() => setViewMode('list'), []),
    onOpenFromUrl: useCallback((docId) => handleEditDocument({ id: docId }, { syncUrl: false }), [handleEditDocument]),
  });

  const handleCloneDocument = async (record) => {
    try {
      await api.post(`/mortgageStampDuty/${record.id}/clone`);
      message.success(`Duplicated "${record.title}"`);
      fetchSavedList();
    } catch (err) {
      console.error(err);
      message.error('Failed to duplicate calculation');
    }
  };

  const handleDeleteDocument = async (record) => {
    try {
      await api.delete(`/mortgageStampDuty/${record.id}`);
      message.success('Calculation moved to Recycle Bin');
      fetchSavedList();
    } catch (err) {
      console.error(err);
      message.error('Failed to delete calculation');
    }
  };

  const handleBackToList = () => {
    if (isDirty) {
      Modal.confirm({
        title: 'Unsaved Changes',
        content: 'If you go back, any unsaved changes will be lost. Do you really want to go back?',
        okText: 'Yes, Go Back',
        okButtonProps: { danger: true },
        cancelText: 'Cancel',
        onOk: () => {
          setIsDirty(false);
          setViewMode('list');
          exitBuilderInUrl();
          fetchSavedList();
        }
      });
      return;
    }
    setViewMode('list');
    exitBuilderInUrl();
    fetchSavedList();
  };

  const handleResetCalculation = () => {
    handleNewCalculation();
  };

  const summaryRow = (label, value, options = {}) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
      <Text type="secondary" style={{ fontSize: 13 }}>{label}</Text>
      <Text style={{ fontSize: 13, fontWeight: options.strong ? 700 : 400, color: options.color || 'inherit' }}>
        {options.prefix || ''}{value}
      </Text>
    </div>
  );

  if (viewMode === 'list') {
    const formatMoney = (val) => {
      if (val === null || val === undefined || isNaN(Number(val))) return '0';
      return Math.round(Number(val)).toLocaleString('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
      });
    };

    const columns = [
      {
        title: 'Document Title',
        dataIndex: 'title',
        key: 'title',
        width: 260,
        render: (text, record) => (
          <div>
            <Button
              type="link"
              style={{
                padding: 0,
                fontWeight: 600,
                height: 'auto',
                textAlign: 'left',
                whiteSpace: 'normal',
                wordBreak: 'break-word',
                lineHeight: 1.35
              }}
              onClick={() => handleEditDocument(record)}
            >
              {text || 'Untitled Mortgage'}
            </Button>
            {record.propertyDetails && (
              <div style={{ fontSize: 11, color: '#64748b', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                {record.propertyDetails}
              </div>
            )}
          </div>
        )
      },
      {
        title: 'Old Party',
        dataIndex: 'clientName',
        key: 'clientName',
        render: (text) => text || '-'
      },
      {
        title: 'Loan Amount',
        dataIndex: 'loanAmount',
        key: 'loanAmount',
        align: 'right',
        render: (val) => <Text style={{ color: '#0f172a' }}>₹ {formatMoney(val)}</Text>
      },
      {
        title: 'Sanction Date',
        dataIndex: 'sanctionDate',
        key: 'sanctionDate',
        width: 120,
        render: (val) => (val ? new Date(val).toLocaleDateString('en-GB') : '-')
      },
      {
        title: 'Grand Total',
        dataIndex: 'grandTotal',
        key: 'grandTotal',
        align: 'right',
        render: (val) => <Text strong style={{ color: '#4f46e5' }}>₹ {formatMoney(val)}</Text>
      },
      {
        title: 'Last Updated',
        dataIndex: 'updatedAt',
        key: 'updatedAt',
        width: 120,
        render: (val) => (val ? new Date(val).toLocaleDateString('en-GB') : '-')
      },
      {
        title: 'Actions',
        key: 'actions',
        width: 130,
        align: 'right',
        render: (_, record) => (
          <Space size={4}>
            <Tooltip title="Edit">
              <Button type="text" size="small" icon={<Edit3 size={15} />} onClick={() => handleEditDocument(record)} />
            </Tooltip>
            <Tooltip title="Duplicate">
              <Button type="text" size="small" icon={<Copy size={15} />} onClick={() => handleCloneDocument(record)} />
            </Tooltip>
            <Popconfirm
              title="Delete calculation?"
              description="This will move the calculation to the Recycle Bin."
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDeleteDocument(record)}
            >
              <Tooltip title="Delete">
                <Button type="text" size="small" danger icon={<Trash2 size={15} />} />
              </Tooltip>
            </Popconfirm>
          </Space>
        )
      }
    ];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Title level={3} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
              Mortgage Stamp Duty
            </Title>
            <Tag color="blue" style={{ borderRadius: 999, fontWeight: 600, fontSize: 12, padding: '2px 10px', margin: 0 }}>
              ({savedList.length})
            </Tag>
          </div>
          <Button type="primary" icon={<Plus size={16} />} onClick={handleNewDocument}>
            New Document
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
              background: '#fff'
            }}
          >
            <Input
              placeholder="Search by title, old party, property details..."
              prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value, { replace: true })}
              allowClear
              style={{ width: 320, padding: '4px 12px' }}
            />
            <Button icon={<RefreshCw size={14} />} onClick={fetchSavedList} loading={listLoading}>
              Refresh
            </Button>
          </div>

          <Table
            className="modern-dashboard-table form-builder-list-table"
            columns={columns}
            dataSource={filteredList}
            rowKey="id"
            loading={listLoading}
            scroll={{ x: true, y: 'calc(100vh - 320px)' }}
            pagination={getPaginationProps({ showSizeChanger: false })}
            locale={{ emptyText: 'No saved Mortgage Stamp Duty calculations yet. Click "New Document" to start.' }}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="mortgage-stamp-duty-page" style={{ maxWidth: 1240, margin: '0 auto', padding: '4px 0 24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Button icon={<ArrowLeft size={14} />} onClick={handleBackToList}>
            Back
          </Button>
          <div style={{
            width: 40, height: 40, borderRadius: 12,
            background: `linear-gradient(135deg, ${accent} 0%, ${accent}cc 100%)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Calculator size={20} color="#fff" />
          </div>
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
              Mortgage Stamp Duty Calculator
            </Title>
            {activeCalculationTitle && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <Tag color="purple" style={{ fontSize: 11, margin: 0, padding: '0 6px' }}>
                  ☁️ {activeCalculationTitle}
                </Tag>
              </div>
            )}
          </div>
        </div>

        <Space size={8} wrap>
          <Button
            icon={<Plus size={14} />}
            onClick={handleNewCalculation}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            New Calculation
          </Button>

          <Button
            icon={<FolderOpen size={14} />}
            onClick={() => setSavedModalVisible(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            Saved Calculations
          </Button>

          <Button
            type="default"
            icon={<Save size={14} style={{ color: accent }} />}
            onClick={() => setSaveModalVisible(true)}
            loading={isSaving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            Save
          </Button>
        </Space>
      </div>

      <Row gutter={[12, 12]}>
        {/* Left Column: Inputs */}
        <Col xs={24} lg={16}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

            {/* Card 1: Party & Property Details */}
            <Card
              size="small"
              className="glass-panel"
              bordered={false}
              title={<span style={{ color: accent, fontSize: 13 }}>જૂની પાર્ટી વિગત (Old Party & Property Details)</span>}
              style={{ position: 'relative', zIndex: 100 }}
            >
              <Row gutter={[12, 12]}>
                <Col xs={24} md={12}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Old Party Name / જૂના પક્ષકારનું નામ
                  </Text>
                  <IndicTransliterate
                    className="mortgage-transliterate"
                    renderComponent={(props) => (
                      <input {...props} className="mortgage-transliterate-input" placeholder="Enter party name" style={{ width: '100%', padding: '7px 11px', height: 36, borderRadius: 8, border: '1px solid #d9d9d9', fontSize: 14 }} />
                    )}
                    value={oldPartyName}
                    onChangeText={(text) => setOldPartyName(text)}
                    lang="gu"
                    enabled
                    hideTransliterateSwitch={false}
                    styles={{ TransliterateSpan: { fontSize: 12 } }}
                  />
                </Col>
                <Col xs={24} md={12}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Property Details / મિલકતની વિગત
                  </Text>
                  <IndicTransliterate
                    className="mortgage-transliterate"
                    renderComponent={(props) => (
                      <input {...props} className="mortgage-transliterate-input" placeholder="Survey No., area, location..." style={{ width: '100%', padding: '7px 11px', height: 36, borderRadius: 8, border: '1px solid #d9d9d9', fontSize: 14 }} />
                    )}
                    value={propertyDetails}
                    onChangeText={(text) => setPropertyDetails(text)}
                    lang="gu"
                    enabled
                    hideTransliterateSwitch={false}
                    styles={{ TransliterateSpan: { fontSize: 12 } }}
                  />
                </Col>
              </Row>
            </Card>

            {/* Card 2: Loan Details */}
            <Card
              size="small"
              className="glass-panel"
              bordered={false}
              title={<span style={{ color: accent, fontSize: 13 }}>લોન વિગત (Loan Details)</span>}
            >
              <Row gutter={[12, 12]}>
                <Col xs={24} md={12}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Loan Amount / લોન રકમ
                  </Text>
                  <InputNumber
                    value={loanAmount}
                    onChange={(v) => setLoanAmount(v ?? 0)}
                    min={0}
                    max={999999999999}
                    formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                    parser={(value) => value.replace(/,/g, '')}
                    style={{ width: '100%' }}
                    prefix="₹"
                  />
                </Col>
                <Col xs={24} md={12}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Loan Sanction Date / લોન મંજૂરી તારીખ
                  </Text>
                  <DatePicker
                    value={sanctionDate ? dayjs(sanctionDate) : null}
                    onChange={(d) => setSanctionDate(d ? d.format('YYYY-MM-DD') : null)}
                    format={DASH_DATE_PICKER_FORMATS}
                    style={{ width: '100%' }}
                    allowClear
                    disabledDate={(current) => current && current.isAfter(dayjs().endOf('day'))}
                  />
                </Col>
              </Row>

              <Divider style={{ margin: '14px 0 10px' }} />

              <Row gutter={[12, 12]}>
                <Col xs={24} md={8}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    <Percent size={11} style={{ verticalAlign: -1, marginRight: 2 }} />
                    Vaparva Parta Duty <Text type="secondary" style={{ fontWeight: 400 }}>(0.35%)</Text>
                  </Text>
                  <div style={{ padding: '6px 12px', backgroundColor: 'rgba(79,70,229,0.06)', borderRadius: 8, border: '1px solid rgba(79,70,229,0.15)' }}>
                    <Text strong style={{ fontSize: 15 }}>₹ {formatMoney(vaparvaDuty)}</Text>
                  </div>
                </Col>
                <Col xs={24} md={8}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Monthly Penalty <Text type="secondary" style={{ fontWeight: 400 }}>(2%)</Text>
                  </Text>
                  <div style={{ padding: '6px 12px', backgroundColor: 'rgba(239,68,68,0.06)', borderRadius: 8, border: '1px solid rgba(239,68,68,0.15)' }}>
                    <Text strong style={{ fontSize: 15, color: '#dc2626' }}>₹ {formatMoney(monthlyPenalty)}</Text>
                  </div>
                </Col>
                <Col xs={24} md={8}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Months till date <Text type="secondary" style={{ fontWeight: 400 }}>(sanction → today)</Text>
                  </Text>
                  <div style={{ padding: '6px 12px', backgroundColor: 'rgba(0,0,0,0.04)', borderRadius: 8, border: '1px solid rgba(0,0,0,0.08)' }}>
                    <Text strong style={{ fontSize: 15 }}>{monthsElapsed}</Text>
                  </div>
                </Col>
              </Row>
            </Card>

            {/* Card 3: 5 Dana Duty & Fees */}
            <Card
              size="small"
              className="glass-panel"
              bordered={false}
              title={<span style={{ color: accent, fontSize: 13 }}>સ્ટેમ્પ ડયુટી અને ફી (Stamp Duty & Fees)</span>}
            >
              <Row gutter={[12, 12]}>
                <Col xs={24} md={12}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    5 Gana Stamp Duty (with penalty) <Text type="secondary" style={{ fontWeight: 400 }}>= Duty × 5</Text>
                  </Text>
                  <div style={{ padding: '6px 12px', backgroundColor: 'rgba(79,70,229,0.06)', borderRadius: 8, border: '1px solid rgba(79,70,229,0.15)' }}>
                    <Text strong style={{ fontSize: 15 }}>₹ {formatMoney(fiveDanaDuty)}</Text>
                  </div>
                </Col>
                <Col xs={24} md={12}>
                  <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 12, color: '#334155' }}>
                    Vakil Fee / વકીલ ફી
                  </Text>
                  <InputNumber
                    value={vakilFee}
                    onChange={(v) => setVakilFee(v ?? 0)}
                    min={0}
                    max={9999999}
                    style={{ width: '100%' }}
                    prefix="₹"
                  />
                </Col>
              </Row>
            </Card>
          </div>
        </Col>

        {/* Right Column: Summary */}
        <Col xs={24} lg={8}>
          <Card
            size="small"
            className="glass-panel"
            bordered={false}
            style={{ position: 'sticky', top: 88, borderTop: `4px solid ${accent}` }}
          >
            <Title level={5} style={{ marginTop: 0, marginBottom: 12, fontSize: 14 }}>
              Summary
            </Title>

            <Space direction="vertical" style={{ width: '100%' }} size="small">
              {summaryRow('Old Party', oldPartyName || '-')}

              <Divider style={{ margin: '4px 0' }} />

              {summaryRow('Loan Amount', `₹ ${formatMoney(loanAmount)}`)}
              {summaryRow('Sanction Date', sanctionDate ? dayjs(sanctionDate).format('DD-MM-YYYY') : '-')}

              <Divider style={{ margin: '4px 0' }} />

              {summaryRow('Vaparva Parta Duty (0.35%)', `₹ ${formatMoney(vaparvaDuty)}`)}
              {summaryRow('Monthly Penalty (2%)', `₹ ${formatMoney(monthlyPenalty)}`)}
              {summaryRow('Months till date', String(monthsElapsed))}
              {summaryRow('Total Monthly Penalty', `₹ ${formatMoney(totalMonthlyPenalty)}`, { strong: true, color: '#dc2626' })}
              {summaryRow('Total Mortgage Stamp Duty', `₹ ${formatMoney(totalMortgageStampDuty)}`, { strong: true, color: accent })}

              <Divider style={{ margin: '4px 0' }} />

              {summaryRow('5 Dana Stamp Duty (×5)', `₹ ${formatMoney(fiveDanaDuty)}`)}
              {summaryRow('Vakil Fee', `₹ ${formatMoney(vakilFee)}`)}

              <div className="pdf-total-cost-box" style={{
                marginTop: 8,
                padding: '12px',
                backgroundColor: 'rgba(0,0,0,0.04)',
                borderRadius: 8,
                textAlign: 'center'
              }}>
                <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600 }}>
                  કુલ રકમ (Grand Total)
                </Text>

                <div style={{ marginBottom: 10 }}>
                  <Text type="secondary" style={{ display: 'block', fontSize: 11, marginBottom: 2 }}>
                    Total Mortgage Stamp Duty + Vakil Fee
                  </Text>
                  <Text strong style={{ fontSize: 20, color: accent }}>
                    ₹ {formatMoney(grandTotalWithStampDuty)}
                  </Text>
                  <div style={{ marginTop: 2 }}>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      = Stamp Duty {formatMoney(totalMortgageStampDuty)} + Vakil Fee {formatMoney(vakilFee)}
                    </Text>
                  </div>
                </div>

                <Divider style={{ margin: '8px 0' }} />

                <div>
                  <Text type="secondary" style={{ display: 'block', fontSize: 11, marginBottom: 2 }}>
                    5 Dana Duty + Vakil Fee
                  </Text>
                  <Text strong style={{ fontSize: 20, color: accent }}>
                    ₹ {formatMoney(grandTotal)}
                  </Text>
                  <div style={{ marginTop: 2 }}>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      = 5 Dana Duty {formatMoney(fiveDanaDuty)} + Vakil Fee {formatMoney(vakilFee)}
                    </Text>
                  </div>
                </div>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* Save to Database Modal */}
      <SaveMortgageModal
        visible={saveModalVisible}
        onClose={() => setSaveModalVisible(false)}
        onSave={handleSaveCalculation}
        calculationData={{
          oldPartyName,
          propertyDetails,
          grandTotal
        }}
        currentDraftTitle={activeCalculationTitle}
        currentDraftId={activeCalculationId}
        isSaving={isSaving}
      />

      {/* Saved Calculations Modal */}
      <SavedMortgageModal
        visible={savedModalVisible}
        onClose={() => setSavedModalVisible(false)}
        onLoadCalculation={handleLoadCalculation}
        currentCalculationId={activeCalculationId}
      />
    </div>
  );
}
