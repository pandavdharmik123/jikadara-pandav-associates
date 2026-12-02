import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  ArrowLeft,
  Download,
  Edit3,
  FileSpreadsheet,
  IndianRupee,
  RefreshCw,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import dayjs from 'dayjs';
import html2pdf from 'html2pdf.js';
import {
  deleteKhatabookEntry,
  deleteKhatabookPayment,
  listKhatabookUserEntries,
  listKhatabookUserPayments,
  listKhatabookUsers,
  updateKhatabookEntry,
} from '../../services/khatabook';
import RecordPaymentModal from './RecordPaymentModal';
import { formatCurrencyPrecise } from '../../utils/currency';
import { formatISTDate } from '../../utils/istDate';
import { Sk, TableLoadingSkeleton } from '../../components/skeletons';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

export default function KhatabookUserDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const printRef = useRef(null);

  const [kbUser, setKbUser] = useState(null);
  const [entries, setEntries] = useState([]);
  const [filteredSummary, setFilteredSummary] = useState({ totalEntries: 0, totalAmount: 0 });
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 });
  const [loading, setLoading] = useState(false);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [monthFilter, setMonthFilter] = useState(null);
  const [yearFilter, setYearFilter] = useState(null);
  const [sortBy, setSortBy] = useState('expenseDate');
  const [sortOrder, setSortOrder] = useState('desc');

  // Edit entry modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const [savingEntry, setSavingEntry] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [payments, setPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [form] = Form.useForm();

  const fetchEntries = useCallback(
    async (page = pagination.page, pageSize = pagination.pageSize) => {
      if (!id) return;
      setLoading(true);
      setPaymentsLoading(true);
      try {
        const params = {
          page,
          pageSize,
          sortBy,
          sortOrder,
        };
        const payParams = { page: 1, pageSize: 200 };
        if (search.trim()) params.search = search.trim();
        if (dateRange && dateRange[0] && dateRange[1]) {
          params.startDate = dateRange[0].format('YYYY-MM-DD');
          params.endDate = dateRange[1].format('YYYY-MM-DD');
          payParams.startDate = params.startDate;
          payParams.endDate = params.endDate;
        } else if (monthFilter) {
          params.month = monthFilter.month() + 1;
          params.year = monthFilter.year();
          payParams.month = params.month;
          payParams.year = params.year;
        } else if (yearFilter) {
          params.year = yearFilter.year();
          payParams.year = params.year;
        }

        const [res, payRes] = await Promise.all([
          listKhatabookUserEntries(id, params),
          listKhatabookUserPayments(id, payParams),
        ]);
        setKbUser(res.user);
        setEntries(res.entries || []);
        setPagination(res.pagination || { page, pageSize, total: 0 });
        setFilteredSummary(res.filteredSummary || { totalEntries: 0, totalAmount: 0 });
        setPayments(payRes.payments || []);
      } catch (err) {
        message.error(err?.response?.data?.error || 'Failed to load Khatabook ledger');
      } finally {
        setLoading(false);
        setPaymentsLoading(false);
      }
    },
    [id, search, dateRange, monthFilter, yearFilter, sortBy, sortOrder, pagination.page, pagination.pageSize]
  );

  useEffect(() => {
    fetchEntries(1, pagination.pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, search, dateRange, monthFilter, yearFilter, sortBy, sortOrder]);

  const openEditModal = async (entry) => {
    setEditingEntry(entry);
    form.setFieldsValue({
      description: entry.description,
      khatabookUserId: entry.khatabookUserId,
    });
    setEditModalOpen(true);
    try {
      const res = await listKhatabookUsers({ status: 'ACTIVE' });
      setActiveUsers(res.users || []);
    } catch {
      setActiveUsers([]);
    }
  };

  const handleSaveEntry = async () => {
    if (!editingEntry) return;
    try {
      const values = await form.validateFields();
      setSavingEntry(true);
      await updateKhatabookEntry(editingEntry.id, values);
      message.success('Khatabook entry updated');
      setEditModalOpen(false);
      fetchEntries(pagination.page, pagination.pageSize);
    } catch (err) {
      if (err?.errorFields) return;
      message.error(err?.response?.data?.error || 'Failed to update entry');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (entry) => {
    try {
      await deleteKhatabookEntry(entry.id);
      message.success('Entry removed from Khatabook (original expense untouched)');
      fetchEntries(pagination.page, pagination.pageSize);
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to remove entry');
    }
  };

  const handleExportCsv = () => {
    if (!entries.length) {
      message.warning('No entries to export');
      return;
    }
    const headers = [
      'Date',
      'Expense Description',
      'Task Title',
      'Client Name',
      'Reference Name',
      'Place',
      'Amount',
    ];
    const escapeCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = entries.map((e) => [
      formatISTDate(e.expenseDate),
      e.description,
      e.taskDetails?.taskTitle || '',
      e.taskDetails?.clientName || '',
      e.taskDetails?.referenceName || '',
      e.taskDetails?.place || '',
      e.amount,
    ]);
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(kbUser?.name || 'Khatabook').replace(/\s+/g, '_')}_Entries.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    setExportingPdf(true);
    try {
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: `${(kbUser?.name || 'Khatabook').replace(/\s+/g, '_')}_Ledger.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(printRef.current)
        .save();
    } catch {
      message.error('Failed to export PDF');
    } finally {
      setExportingPdf(false);
    }
  };

  const activeUserOptions = useMemo(
    () =>
      activeUsers.map((u) => ({
        value: u.id,
        label: u.mobileNumber ? `${u.name} (${u.mobileNumber})` : u.name,
      })),
    [activeUsers]
  );

  const columns = [
    {
      title: 'Date',
      dataIndex: 'expenseDate',
      key: 'expenseDate',
      width: 130,
      sorter: true,
      sortOrder: sortBy === 'expenseDate' ? (sortOrder === 'asc' ? 'ascend' : 'descend') : null,
      render: (val) => formatISTDate(val),
    },
    {
      title: 'Expense Description',
      dataIndex: 'description',
      key: 'description',
      render: (text, record) => (
        <div>
          <Text strong>{text}</Text>
          {record.reassignedFromUserId && (
            <div>
              <Tag color="purple" style={{ fontSize: 10, marginTop: 2 }}>
                Reassigned
              </Tag>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Task Title',
      key: 'taskTitle',
      render: (_, record) => record.taskDetails?.taskTitle || <Text type="secondary">—</Text>,
    },
    {
      title: 'Client Name',
      key: 'clientName',
      render: (_, record) => record.taskDetails?.clientName || <Text type="secondary">—</Text>,
    },
    {
      title: 'Reference Name',
      key: 'referenceName',
      render: (_, record) => record.taskDetails?.referenceName || <Text type="secondary">—</Text>,
    },
    {
      title: 'Place',
      key: 'place',
      render: (_, record) => record.taskDetails?.place || <Text type="secondary">—</Text>,
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      width: 150,
      sorter: true,
      sortOrder: sortBy === 'amount' ? (sortOrder === 'asc' ? 'ascend' : 'descend') : null,
      render: (val) => (
        <Text strong style={{ color: '#dc2626' }}>
          {formatCurrencyPrecise(val)}
        </Text>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      align: 'right',
      width: 110,
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="Edit / Reassign Entry">
            <Button
              type="text"
              size="small"
              icon={<Edit3 size={15} />}
              onClick={() => openEditModal(record)}
            />
          </Tooltip>
          <Popconfirm
            title="Remove entry from Khatabook?"
            description="Only this Khatabook entry is deleted; the original expense stays untouched."
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDeleteEntry(record)}
          >
            <Tooltip title="Remove from Khatabook">
              <Button type="text" size="small" danger icon={<Trash2 size={15} />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space size={10}>
          <Button icon={<ArrowLeft size={14} />} onClick={() => navigate('/app/khatabook')}>
            Back
          </Button>
          <Title level={3} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            {kbUser?.name || 'Khatabook Details'}
          </Title>
          {kbUser?.status && (
            <Tag color={kbUser.status === 'ACTIVE' ? 'green' : 'default'}>
              {kbUser.status === 'ACTIVE' ? 'Active' : 'Inactive'}
            </Tag>
          )}
        </Space>

        <Space wrap>
          <Button
            icon={<IndianRupee size={14} />}
            onClick={() => {
              setEditingPayment(null);
              setPaymentModalOpen(true);
            }}
          >
            Record Payment
          </Button>
          <Button icon={<FileSpreadsheet size={14} />} onClick={handleExportCsv}>
            Export Excel (CSV)
          </Button>
          <Button
            type="primary"
            icon={<Download size={14} />}
            loading={exportingPdf}
            onClick={handleExportPdf}
          >
            Export PDF
          </Button>
        </Space>
      </div>

      {/* Printable / Summary Section */}
      <div ref={printRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card
          bordered={false}
          style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
          styles={{ body: { padding: '16px 20px' } }}
        >
          <Row gutter={[16, 12]} align="middle">
            <Col xs={24} md={9}>
              {loading && !kbUser ? (
                <Space direction="vertical" size={8}>
                  <Sk w={180} h={20} r={6} />
                  <Sk w={220} h={13} r={5} />
                </Space>
              ) : (
                <Space direction="vertical" size={4}>
                  <Space size={8}>
                    <User size={15} color="#4f46e5" />
                    <Text strong style={{ fontSize: 16 }}>
                      {kbUser?.name || '—'}
                    </Text>
                  </Space>
                  {kbUser?.description && (
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      {kbUser.description}
                    </Text>
                  )}
                </Space>
              )}
            </Col>
            <Col xs={12} sm={6} md={3}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Entries
              </Text>
              {loading && !kbUser ? (
                <Sk w={48} h={22} r={6} style={{ marginTop: 6 }} />
              ) : (
                <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>
                  {kbUser?.totalEntries ?? filteredSummary.totalEntries}
                </div>
              )}
            </Col>
            <Col xs={12} sm={6} md={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {Number(kbUser?.openingBalance ?? 0) !== 0
                  ? `Assigned (+ ${formatCurrencyPrecise(kbUser.openingBalance)} Carry Fwd)`
                  : 'Total Assigned'}
              </Text>
              {loading && !kbUser ? (
                <Sk w={92} h={22} r={6} style={{ marginTop: 6 }} />
              ) : (
                <div style={{ fontSize: 20, fontWeight: 700, color: '#0284c7' }}>
                  {formatCurrencyPrecise(kbUser?.totalAmount ?? filteredSummary.totalAmount)}
                </div>
              )}
            </Col>
            <Col xs={12} sm={6} md={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Total Paid
              </Text>
              {loading && !kbUser ? (
                <Sk w={84} h={22} r={6} style={{ marginTop: 6 }} />
              ) : (
                <div style={{ fontSize: 20, fontWeight: 700, color: '#059669' }}>
                  {formatCurrencyPrecise(kbUser?.totalPaid ?? 0)}
                </div>
              )}
            </Col>
            <Col xs={12} sm={6} md={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {Number(kbUser?.pendingAmount ?? 0) < 0 ? 'Advance' : 'Pending'}
              </Text>
              {loading && !kbUser ? (
                <Sk w={84} h={22} r={6} style={{ marginTop: 6 }} />
              ) : (
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: Number(kbUser?.pendingAmount ?? 0) > 0 ? '#dc2626' : '#059669',
                  }}
                >
                  {formatCurrencyPrecise(Math.abs(Number(kbUser?.pendingAmount ?? 0)))}
                </div>
              )}
            </Col>
          </Row>
        </Card>

        {/* Entries Table Card */}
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
              gap: 10,
              flexWrap: 'wrap',
              borderBottom: '1px solid #f1f5f9',
              background: '#fff',
            }}
          >
            <Space wrap>
              <Input
                placeholder="Search description..."
                prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                allowClear
                style={{ width: 240, padding: '4px 12px' }}
              />
              <RangePicker
                value={dateRange}
                onChange={(val) => {
                  setDateRange(val);
                  if (val) {
                    setMonthFilter(null);
                    setYearFilter(null);
                  }
                }}
                format="DD/MM/YYYY"
                allowClear
              />
              <DatePicker
                picker="month"
                placeholder="Monthly filter"
                value={monthFilter}
                onChange={(val) => {
                  setMonthFilter(val);
                  if (val) {
                    setDateRange(null);
                    setYearFilter(null);
                  }
                }}
                format="MMM YYYY"
                allowClear
              />
              <DatePicker
                picker="year"
                placeholder="Yearly filter"
                value={yearFilter}
                onChange={(val) => {
                  setYearFilter(val);
                  if (val) {
                    setDateRange(null);
                    setMonthFilter(null);
                  }
                }}
                allowClear
              />
            </Space>

            <Button
              icon={<RefreshCw size={14} />}
              onClick={() => fetchEntries(pagination.page, pagination.pageSize)}
              loading={loading}
            >
              Refresh
            </Button>
          </div>

          <Tabs
            tabBarStyle={{ paddingInline: 16, marginBottom: 0, background: '#f8fafc' }}
            items={[
              {
                key: 'entries',
                label: `Assigned Expenses (${pagination.total})`,
                children: (
                  <Table
                    className="modern-dashboard-table form-builder-list-table"
                    columns={columns}
                    dataSource={loading ? [] : entries}
                    rowKey="id"
                    scroll={{ x: true, y: 'calc(100vh - 380px)' }}
                    onChange={(pag, _filters, sorter) => {
                      const nextSortBy = sorter?.field === 'amount' ? 'amount' : 'expenseDate';
                      const nextSortOrder = sorter?.order === 'ascend' ? 'asc' : 'desc';
                      if (sorter?.field) {
                        setSortBy(nextSortBy);
                        setSortOrder(nextSortOrder);
                      }
                      fetchEntries(pag.current || 1, pag.pageSize || 10);
                    }}
                    pagination={{
                      current: pagination.page,
                      pageSize: pagination.pageSize,
                      total: pagination.total,
                      showSizeChanger: true,
                      pageSizeOptions: ['10', '20', '50', '100'],
                    }}
                    locale={{
                      emptyText: loading ? (
                        <TableLoadingSkeleton rows={6} columns={8} />
                      ) : (
                        'No assigned Khatabook entries found for this user.'
                      ),
                    }}
                  />
                ),
              },
              {
                key: 'payments',
                label: `Payments (${payments.length})`,
                children: (
                  <Table
                    className="modern-dashboard-table form-builder-list-table"
                    rowKey="id"
                    dataSource={paymentsLoading ? [] : payments}
                    scroll={{ x: true, y: 'calc(100vh - 380px)' }}
                    pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
                    locale={{
                      emptyText: paymentsLoading ? (
                        <TableLoadingSkeleton rows={4} columns={6} />
                      ) : (
                        'No payments recorded for this user yet.'
                      ),
                    }}
                    columns={[
                      {
                        title: 'Payment Date',
                        dataIndex: 'paymentDate',
                        key: 'paymentDate',
                        width: 130,
                        render: (val) => formatISTDate(val),
                      },
                      {
                        title: 'Mode',
                        dataIndex: 'paymentMode',
                        key: 'paymentMode',
                        width: 140,
                        render: (val) => <Tag color="blue">{val || 'CASH'}</Tag>,
                      },
                      {
                        title: 'Reference',
                        dataIndex: 'reference',
                        key: 'reference',
                        render: (val) => val || <Text type="secondary">—</Text>,
                      },
                      {
                        title: 'Paid Amount',
                        dataIndex: 'amount',
                        key: 'amount',
                        align: 'right',
                        width: 150,
                        render: (val) => (
                          <Text strong style={{ color: '#059669' }}>
                            {formatCurrencyPrecise(val)}
                          </Text>
                        ),
                      },
                      {
                        title: 'Actions',
                        key: 'actions',
                        align: 'right',
                        width: 100,
                        render: (_, record) => (
                          <Space size={2}>
                            <Tooltip title="Edit Payment">
                              <Button
                                type="text"
                                size="small"
                                icon={<Edit3 size={14} />}
                                onClick={() => {
                                  setEditingPayment(record);
                                  setPaymentModalOpen(true);
                                }}
                              />
                            </Tooltip>
                            <Popconfirm
                              title="Delete payment?"
                              okText="Delete"
                              okButtonProps={{ danger: true }}
                              onConfirm={async () => {
                                await deleteKhatabookPayment(record.id);
                                message.success('Payment deleted');
                                fetchEntries(pagination.page, pagination.pageSize);
                              }}
                            >
                              <Tooltip title="Delete Payment">
                                <Button type="text" size="small" danger icon={<Trash2 size={14} />} />
                              </Tooltip>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </Card>
      </div>

      {/* Record / Edit Payment Modal */}
      <RecordPaymentModal
        open={paymentModalOpen}
        user={kbUser}
        editingPayment={editingPayment}
        onClose={() => setPaymentModalOpen(false)}
        onSaved={() => fetchEntries(pagination.page, pagination.pageSize)}
      />

      {/* Edit Entry / Notes Modal */}
      <Modal
        open={editModalOpen}
        onCancel={() => setEditModalOpen(false)}
        title="Edit Khatabook Entry"
        onOk={handleSaveEntry}
        okText="Save Changes"
        confirmLoading={savingEntry}
        destroyOnClose
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
          Editing or reassigning this entry updates only Khatabook. The original expense record remains unchanged.
        </Text>
        <Form form={form} layout="vertical">
          <Form.Item
            name="description"
            label="Expense Description"
            rules={[{ required: true, message: 'Description is required' }]}
          >
            <Input maxLength={250} />
          </Form.Item>
          <Form.Item name="khatabookUserId" label="Assigned Khatabook User (Optional Reassignment)">
            <Select showSearch optionFilterProp="label" options={activeUserOptions} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
