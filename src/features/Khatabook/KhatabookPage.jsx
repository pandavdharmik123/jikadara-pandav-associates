import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useTableQueryState, { useDebouncedSearchParam } from '../../hooks/useTableQueryState';
import { buildDetailUrl, getNavigationState, parsePositiveInt } from '../../utils/tableQueryHelpers';
import {
  Button,
  Card,
  Col,
  Collapse,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  IndianRupee,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import dayjs from 'dayjs';
import {
  createKhatabookUser,
  deleteKhatabookEntry,
  deleteKhatabookPayment,
  deleteKhatabookUser,
  listKhatabookUserEntries,
  listKhatabookUserPayments,
  listKhatabookUsers,
  updateKhatabookEntry,
  updateKhatabookUser,
  updateKhatabookUserStatus,
} from '../../services/khatabook';
import RecordPaymentModal from './RecordPaymentModal';
import { Sk, TableSkeleton } from '../../components/skeletons';
import { formatCurrencyPrecise } from '../../utils/currency';
import { formatISTDate } from '../../utils/istDate';

const { Title, Text } = Typography;

export default function KhatabookPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentYear = dayjs().year();
  const currentMonth = dayjs().month() + 1; // 1-12

  const {
    search,
    filters,
    setSearch,
    setFilter,
  } = useTableQueryState({
    defaultFilters: {
      status: 'ALL',
      reportType: 'MONTHLY',
      year: String(currentYear),
      month: String(currentMonth),
    },
    resetPageOnFilterChange: false,
  });

  const [searchInput, setSearchInput, debouncedSearch] = useDebouncedSearchParam(search, setSearch, 300);
  const statusFilter = filters.status || 'ALL';
  const reportType = ['MONTHLY', 'YEARLY', 'ALL'].includes(filters.reportType)
    ? filters.reportType
    : 'MONTHLY';
  const selectedYear = parsePositiveInt(filters.year, currentYear, { min: 1990, max: 2100 });
  const selectedMonth = parsePositiveInt(filters.month, currentMonth, { min: 1, max: 12 });

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    totalUsers: 0,
    activeUsers: 0,
    totalAssignedExpenses: 0,
    totalAssignedAmount: 0,
  });
  const [loading, setLoading] = useState(false);

  // Accordion expanded keys & per-user cached entries + payments
  const [activeKeys, setActiveKeys] = useState([]);
  const [entriesByUser, setEntriesByUser] = useState({});
  const [loadingEntriesByUser, setLoadingEntriesByUser] = useState({});
  const [paymentsByUser, setPaymentsByUser] = useState({});
  const [loadingPaymentsByUser, setLoadingPaymentsByUser] = useState({});
  const [paymentModalState, setPaymentModalState] = useState(null);

  // Add / Edit User Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [savingUser, setSavingUser] = useState(false);
  const [form] = Form.useForm();

  // Edit Entry Modal state
  const [editEntryModalOpen, setEditEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [entryForm] = Form.useForm();

  const periodParams = useMemo(() => {
    if (reportType === 'MONTHLY') {
      return { month: selectedMonth, year: selectedYear };
    }
    if (reportType === 'YEARLY') {
      return { year: selectedYear };
    }
    return {};
  }, [reportType, selectedMonth, selectedYear]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listKhatabookUsers({
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...periodParams,
      });
      setUsers(res.users || []);
      setSummary(
        res.summary || {
          totalUsers: 0,
          activeUsers: 0,
          totalAssignedExpenses: 0,
          totalAssignedAmount: 0,
        }
      );
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to load Khatabook users');
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, periodParams]);

  const fetchEntriesForUser = useCallback(
    async (userId) => {
      if (!userId) return;
      setLoadingEntriesByUser((prev) => ({ ...prev, [userId]: true }));
      setLoadingPaymentsByUser((prev) => ({ ...prev, [userId]: true }));
      try {
        const [entriesRes, paymentsRes] = await Promise.all([
          listKhatabookUserEntries(userId, {
            ...periodParams,
            page: 1,
            pageSize: 200,
            sortBy: 'expenseDate',
            sortOrder: 'desc',
          }),
          listKhatabookUserPayments(userId, {
            ...periodParams,
            page: 1,
            pageSize: 200,
          }),
        ]);
        setEntriesByUser((prev) => ({ ...prev, [userId]: entriesRes.entries || [] }));
        setPaymentsByUser((prev) => ({ ...prev, [userId]: paymentsRes.payments || [] }));
      } catch (err) {
        message.error(err?.response?.data?.error || 'Failed to load user ledger');
      } finally {
        setLoadingEntriesByUser((prev) => ({ ...prev, [userId]: false }));
        setLoadingPaymentsByUser((prev) => ({ ...prev, [userId]: false }));
      }
    },
    [periodParams]
  );

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Reload currently expanded accordion panels whenever period changes
  useEffect(() => {
    setEntriesByUser({});
    setPaymentsByUser({});
    activeKeys.forEach((uid) => {
      fetchEntriesForUser(uid);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodParams]);

  const handleAccordionChange = (keys) => {
    const nextKeys = Array.isArray(keys) ? keys : keys ? [keys] : [];
    setActiveKeys(nextKeys);
    nextKeys.forEach((uid) => {
      if (!entriesByUser[uid] && !loadingEntriesByUser[uid]) {
        fetchEntriesForUser(uid);
      }
    });
  };

  const openAddModal = () => {
    setEditingUser(null);
    form.resetFields();
    form.setFieldsValue({ status: 'ACTIVE' });
    setModalOpen(true);
  };

  const openEditModal = (record, e) => {
    e?.stopPropagation?.();
    setEditingUser(record);
    form.setFieldsValue({
      name: record.name,
      description: record.description || '',
      status: record.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const handleSaveUser = async () => {
    try {
      const values = await form.validateFields();
      setSavingUser(true);
      if (editingUser) {
        await updateKhatabookUser(editingUser.id, values);
        message.success(`Updated "${values.name}"`);
      } else {
        await createKhatabookUser(values);
        message.success(`Created Khatabook user "${values.name}"`);
      }
      setModalOpen(false);
      fetchUsers();
    } catch (err) {
      if (err?.errorFields) return;
      message.error(err?.response?.data?.error || 'Failed to save Khatabook user');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleStatus = async (record) => {
    const nextStatus = record.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await updateKhatabookUserStatus(record.id, nextStatus);
      message.success(
        `${record.name} marked as ${nextStatus === 'ACTIVE' ? 'Active' : 'Inactive'}`
      );
      fetchUsers();
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to update status');
    }
  };

  const handleDeleteUser = async (record) => {
    try {
      await deleteKhatabookUser(record.id);
      message.success(`Deleted "${record.name}"`);
      fetchUsers();
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to delete user');
    }
  };

  const openEditEntryModal = (entry) => {
    setEditingEntry(entry);
    entryForm.setFieldsValue({
      description: entry.description,
      khatabookUserId: entry.khatabookUserId,
    });
    setEditEntryModalOpen(true);
  };

  const handleSaveEntry = async () => {
    if (!editingEntry) return;
    try {
      const values = await entryForm.validateFields();
      setSavingEntry(true);
      await updateKhatabookEntry(editingEntry.id, values);
      message.success('Khatabook entry updated');
      setEditEntryModalOpen(false);
      fetchUsers();
      fetchEntriesForUser(editingEntry.khatabookUserId);
      if (values.khatabookUserId && values.khatabookUserId !== editingEntry.khatabookUserId) {
        fetchEntriesForUser(values.khatabookUserId);
      }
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
      fetchUsers();
      fetchEntriesForUser(entry.khatabookUserId);
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to remove entry');
    }
  };

  const handleDeletePayment = async (payment) => {
    try {
      await deleteKhatabookPayment(payment.id);
      message.success('Payment deleted');
      fetchUsers();
      fetchEntriesForUser(payment.khatabookUserId);
    } catch (err) {
      message.error(err?.response?.data?.error || 'Failed to delete payment');
    }
  };

  const activeUserOptions = useMemo(
    () =>
      users
        .filter((u) => u.status === 'ACTIVE')
        .map((u) => ({
          value: u.id,
          label: u.mobileNumber ? `${u.name} (${u.mobileNumber})` : u.name,
        })),
    [users]
  );

  const summaryCards = [
    {
      title: 'Total Users',
      value: `${summary.totalUsers} (${summary.activeUsers} Active)`,
      icon: <Users size={15} color="#4f46e5" />,
      bg: '#eef2ff',
    },
    {
      title: 'Assigned Amount',
      value: formatCurrencyPrecise(summary.totalAssignedAmount ?? 0),
      icon: <Receipt size={15} color="#0284c7" />,
      bg: '#e0f2fe',
    },
    {
      title: 'Total Paid',
      value: formatCurrencyPrecise(summary.totalPaidAmount ?? 0),
      icon: <Wallet size={15} color="#059669" />,
      bg: '#ecfdf5',
    },
    {
      title: Number(summary.totalPendingAmount ?? 0) < 0 ? 'Advance Paid' : 'Total Pending',
      value: formatCurrencyPrecise(Math.abs(Number(summary.totalPendingAmount ?? 0))),
      subtitle:
        Number(summary.totalOpeningBalance ?? 0) !== 0
          ? `incl. ${formatCurrencyPrecise(summary.totalOpeningBalance)} carry fwd`
          : null,
      icon: <IndianRupee size={15} color="#dc2626" />,
      bg: '#fef2f2',
    },
  ];

  const entryColumns = [
    {
      title: 'Date',
      dataIndex: 'expenseDate',
      key: 'expenseDate',
      width: 115,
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
      width: 125,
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
      width: 96,
      render: (_, record) => (
        <Space size={2}>
          <Tooltip title="Edit / Reassign Entry">
            <Button
              type="text"
              size="small"
              icon={<Edit3 size={14} />}
              onClick={() => openEditEntryModal(record)}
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
              <Button type="text" size="small" danger icon={<Trash2 size={14} />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const paymentColumns = [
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
                const targetUser = users.find((u) => u.id === record.khatabookUserId);
                setPaymentModalState({ user: targetUser, editingPayment: record });
              }}
            />
          </Tooltip>
          <Popconfirm
            title="Delete payment?"
            description="This will recalculate the user's pending balance."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDeletePayment(record)}
          >
            <Tooltip title="Delete Payment">
              <Button type="text" size="small" danger icon={<Trash2 size={14} />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const accordionItems = users.map((user) => {
    const userEntries = entriesByUser[user.id] || [];
    const userPayments = paymentsByUser[user.id] || [];
    const isPanelLoading = Boolean(loadingEntriesByUser[user.id] || loadingPaymentsByUser[user.id]);
    const hasLinkedRecords = (user.totalEntries ?? 0) > 0 || (user.totalPayments ?? 0) > 0;
    const pendingAmount = Number(user.pendingAmount ?? 0);

    return {
      key: user.id,
      label: (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            width: '100%',
            paddingRight: 4,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
              {user.name}
            </Text>
            <Tag color={user.status === 'ACTIVE' ? 'green' : 'default'} style={{ margin: 0 }}>
              {user.status === 'ACTIVE' ? 'Active' : 'Inactive'}
            </Tag>
          </div>

          <Space
            size={8}
            wrap
            onClick={(e) => e.stopPropagation()}
          >
            {Number(user.openingBalance ?? 0) !== 0 && (
              <Tag color="orange" style={{ margin: 0, fontWeight: 600 }}>
                {Number(user.openingBalance) < 0
                  ? `Prev Adv: ${formatCurrencyPrecise(Math.abs(Number(user.openingBalance)))}`
                  : `Carry Fwd: ${formatCurrencyPrecise(user.openingBalance)}`}
              </Tag>
            )}
            <Tag color="blue" style={{ margin: 0, fontWeight: 600 }}>
              {user.totalEntries ?? 0} {user.totalEntries === 1 ? 'Entry' : 'Entries'} · {formatCurrencyPrecise(user.totalAmount ?? 0)}
            </Tag>
            <Tag color="green" style={{ margin: 0, fontWeight: 600 }}>
              Paid: {formatCurrencyPrecise(user.totalPaid ?? 0)}
            </Tag>
            <Tag
              color={pendingAmount > 0 ? 'red' : 'success'}
              style={{ margin: 0, fontWeight: 700 }}
            >
              {pendingAmount < 0
                ? `Advance: ${formatCurrencyPrecise(Math.abs(pendingAmount))}`
                : `Pending: ${formatCurrencyPrecise(pendingAmount)}`}
            </Tag>
            <Button
              size="small"
              type="primary"
              ghost
              icon={<IndianRupee size={13} />}
              onClick={() => setPaymentModalState({ user, editingPayment: null })}
            >
              Pay
            </Button>
            <Space size={4}>
              <Tooltip title="Open Full Khatabook Details">
                <Button
                  type="text"
                  size="small"
                  icon={<Eye size={15} />}
                  onClick={() =>
                    navigate(
                      buildDetailUrl(`/app/khatabook/${user.id}`, location, { preserveMode: 'fromParam' }),
                      { state: getNavigationState(location) }
                    )
                  }
                />
              </Tooltip>
              <Tooltip title="Edit User">
                <Button
                  type="text"
                  size="small"
                  icon={<Edit3 size={15} />}
                  onClick={(e) => openEditModal(user, e)}
                />
              </Tooltip>
              <Tooltip title={user.status === 'ACTIVE' ? 'Deactivate User' : 'Activate User'}>
                <Switch
                  size="small"
                  checked={user.status === 'ACTIVE'}
                  onChange={() => handleToggleStatus(user)}
                />
              </Tooltip>
              <Popconfirm
                title="Delete Khatabook user?"
                description={
                  hasLinkedRecords
                    ? 'Users with assigned entries or payments cannot be deleted. Deactivate instead.'
                    : 'This will permanently delete this Khatabook user.'
                }
                okText="Delete"
                okButtonProps={{ danger: true, disabled: hasLinkedRecords }}
                onConfirm={() => handleDeleteUser(user)}
              >
                <Tooltip
                  title={
                    hasLinkedRecords
                      ? 'Cannot delete user with assigned entries or payments'
                      : 'Delete User'
                  }
                >
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<Trash2 size={15} />}
                    disabled={hasLinkedRecords}
                  />
                </Tooltip>
              </Popconfirm>
            </Space>
          </Space>
        </div>
      ),
      children: isPanelLoading ? (
        <div style={{ background: '#ffffff' }}>
          <div
            style={{
              display: 'flex',
              gap: 20,
              padding: '10px 16px',
              background: '#f8fafc',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <Sk w={132} h={14} r={4} />
            <Sk w={92} h={14} r={4} />
          </div>
          <div style={{ padding: '12px 16px' }}>
            <TableSkeleton rows={3} columns={8} showHead compact />
          </div>
        </div>
      ) : (
        <Tabs
          size="small"
          tabBarStyle={{ paddingInline: 16, marginBottom: 0, background: '#f8fafc' }}
          items={[
            {
              key: 'entries',
              label: `Assigned Expenses (${userEntries.length})`,
              children: (
                <Table
                  className="modern-dashboard-table"
                  columns={entryColumns}
                  dataSource={userEntries}
                  rowKey="id"
                  size="small"
                  scroll={{ x: 'max-content' }}
                  pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
                  locale={{
                    emptyText: 'No Khatabook records for this user in the selected period.',
                  }}
                />
              ),
            },
            {
              key: 'payments',
              label: `Payments (${userPayments.length})`,
              children: (
                <Table
                  className="modern-dashboard-table"
                  columns={paymentColumns}
                  dataSource={userPayments}
                  rowKey="id"
                  size="small"
                  scroll={{ x: 'max-content' }}
                  pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
                  locale={{
                    emptyText: 'No payments recorded for this user in the selected period.',
                  }}
                />
              ),
            },
          ]}
        />
      ),
    };
  });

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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BookOpen size={24} color="#4f46e5" />
          <Title level={3} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
            Khatabook
          </Title>
          <Tag
            color="blue"
            style={{ borderRadius: 999, fontWeight: 600, fontSize: 12, padding: '2px 10px', margin: 0 }}
          >
            ({summary.totalUsers})
          </Tag>
        </div>

        <Space wrap>
          <Select
            aria-label="Report type"
            value={reportType}
            onChange={(val) => setFilter('reportType', val)}
            style={{ width: 120 }}
            options={[
              { value: 'MONTHLY', label: 'Monthly' },
              { value: 'YEARLY', label: 'Yearly' },
              { value: 'ALL', label: 'All Time' },
            ]}
          />

          {reportType === 'MONTHLY' && (
            <Select
              aria-label="Report month"
              value={selectedMonth}
              onChange={(val) => setFilter('month', String(val))}
              style={{ width: 130 }}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: i + 1,
                label: dayjs().month(i).format('MMMM'),
              }))}
            />
          )}

          {(reportType === 'MONTHLY' || reportType === 'YEARLY') && (
            <DatePicker
              aria-label="Report year"
              picker="year"
              value={dayjs().year(selectedYear)}
              onChange={(date) => setFilter('year', String(date ? date.year() : currentYear))}
              style={{ width: 100 }}
              allowClear={false}
            />
          )}

          <Button type="primary" icon={<Plus size={16} />} onClick={openAddModal}>
            Add Khatabook User
          </Button>
        </Space>
      </div>

      {/* Summary Cards */}
      <Row gutter={[10, 10]}>
        {summaryCards.map((card) => (
          <Col xs={24} sm={12} lg={6} key={card.title}>
            <Card
              bordered={false}
              style={{
                borderRadius: 10,
                border: '1px solid #e2e8f0',
                height: '100%',
              }}
              styles={{ body: { padding: '10px 14px' } }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                {loading ? (
                  <>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Sk w={96} h={11} r={4} />
                      <Sk w={84} h={18} r={6} style={{ marginTop: 6 }} />
                    </div>
                    <Sk w={32} h={32} r={8} />
                  </>
                ) : (
                  <>
                    <div style={{ minWidth: 0 }}>
                      <Text type="secondary" style={{ fontSize: 11.5, fontWeight: 600, display: 'block', lineHeight: 1.2 }}>
                        {card.title}
                      </Text>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'baseline',
                          gap: 6,
                          flexWrap: 'wrap',
                          marginTop: 3,
                        }}
                      >
                        <span style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
                          {card.value}
                        </span>
                        {card.subtitle && (
                          <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.2 }}>
                            ({card.subtitle})
                          </Text>
                        )}
                      </div>
                    </div>
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: card.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {card.icon}
                    </div>
                  </>
                )}
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Filter Bar + User Accordions */}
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
          <Space wrap>
            <Input
              placeholder="Search user name, description..."
              prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              allowClear
              style={{ width: 300, padding: '4px 12px' }}
            />
            <Select
              value={statusFilter}
              onChange={(val) => setFilter('status', val)}
              style={{ width: 150 }}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
          </Space>
          <Button
            icon={<RefreshCw size={14} />}
            onClick={() => {
              fetchUsers();
              activeKeys.forEach((uid) => fetchEntriesForUser(uid));
            }}
            loading={loading}
          >
            Refresh
          </Button>
        </div>

        <div style={{ padding: 0, background: '#ffffff' }}>
          {loading ? (
            <div>
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  style={{
                    borderBottom: idx < 2 ? '1px solid #f1f5f9' : 'none',
                  }}
                >
                  <div
                    style={{
                      padding: '12px 16px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Sk w={14} h={14} r={4} />
                      <Sk w={120 + idx * 18} h={15} r={5} />
                      <Sk w={52} h={20} r={6} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Sk w={92} h={22} r={6} />
                      <Sk w={72} h={22} r={6} />
                      <Sk w={86} h={22} r={6} />
                      <Sk w={58} h={24} r={6} />
                      <Sk w={24} h={24} r={6} />
                      <Sk w={24} h={24} r={6} />
                      <Sk w={34} h={20} r={10} />
                      <Sk w={24} h={24} r={6} />
                    </div>
                  </div>
                  {idx === 0 && (
                    <div style={{ borderTop: '1px solid #f1f5f9' }}>
                      <div
                        style={{
                          display: 'flex',
                          gap: 20,
                          padding: '10px 16px',
                          background: '#f8fafc',
                          borderBottom: '1px solid #f1f5f9',
                        }}
                      >
                        <Sk w={132} h={14} r={4} />
                        <Sk w={92} h={14} r={4} />
                      </div>
                      <div style={{ padding: '12px 16px' }}>
                        <TableSkeleton rows={3} columns={8} showHead compact />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : users.length === 0 ? (
            <div style={{ padding: 24 }}>
              <Empty description='No Khatabook users yet. Click "+ Add Khatabook User" to create one.' />
            </div>
          ) : (
            <Collapse
              className="khatabook-accordion"
              bordered={false}
              activeKey={activeKeys}
              onChange={handleAccordionChange}
              items={accordionItems}
              style={{ background: '#ffffff', borderRadius: 0 }}
            />
          )}
        </div>
        <style>{`
          .khatabook-accordion .ant-collapse-item,
          .khatabook-accordion .ant-collapse-panel,
          .khatabook-accordion .ant-collapse-content,
          .khatabook-accordion .ant-collapse-body,
          .khatabook-accordion .ant-collapse-content-box {
            padding: 0 !important;
            border-radius: 0 !important;
          }
          .khatabook-accordion .ant-table-wrapper,
          .khatabook-accordion .ant-table,
          .khatabook-accordion .ant-table-container,
          .khatabook-accordion .ant-table-content,
          .khatabook-accordion .ant-table-thead > tr > th,
          .khatabook-accordion .ant-table-tbody > tr > td {
            border-radius: 0 !important;
            border-start-start-radius: 0 !important;
            border-start-end-radius: 0 !important;
            border-end-start-radius: 0 !important;
            border-end-end-radius: 0 !important;
          }
        `}</style>
      </Card>

      {/* Add / Edit Khatabook User Modal */}
      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={
          <Space size={8}>
            <CheckCircle2 size={18} style={{ color: '#4f46e5' }} />
            <span>{editingUser ? 'Edit Khatabook User' : 'Add Khatabook User'}</span>
          </Space>
        }
        onOk={handleSaveUser}
        okText="Save User"
        cancelText="Cancel"
        confirmLoading={savingUser}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="name"
            label="Full Name"
            rules={[
              { required: true, message: 'Full Name is required' },
              { whitespace: true, message: 'Full Name cannot be blank' },
            ]}
          >
            <Input placeholder="Enter full name" maxLength={120} />
          </Form.Item>

          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} placeholder="Optional notes / description" maxLength={300} />
          </Form.Item>

          <Form.Item name="status" label="Status" initialValue="ACTIVE">
            <Select
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Edit Entry / Notes Modal */}
      <Modal
        open={editEntryModalOpen}
        onCancel={() => setEditEntryModalOpen(false)}
        title="Edit Khatabook Entry"
        onOk={handleSaveEntry}
        okText="Save Changes"
        confirmLoading={savingEntry}
        destroyOnClose
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
          Editing or reassigning this entry updates only Khatabook. The original expense record remains unchanged.
        </Text>
        <Form form={entryForm} layout="vertical">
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

      {/* Record / Edit Payment Modal */}
      <RecordPaymentModal
        open={Boolean(paymentModalState)}
        user={paymentModalState?.user || null}
        editingPayment={paymentModalState?.editingPayment || null}
        onClose={() => setPaymentModalState(null)}
        onSaved={() => {
          fetchUsers();
          if (paymentModalState?.user?.id) {
            fetchEntriesForUser(paymentModalState.user.id);
          }
        }}
      />
    </div>
  );
}
