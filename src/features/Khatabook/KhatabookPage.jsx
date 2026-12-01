import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Spin,
  Switch,
  Table,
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
  MapPin,
  Phone,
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
  deleteKhatabookUser,
  listKhatabookUserEntries,
  listKhatabookUsers,
  updateKhatabookEntry,
  updateKhatabookUser,
  updateKhatabookUserStatus,
} from '../../services/khatabook';
import { formatCurrencyPrecise } from '../../utils/currency';
import { formatISTDate } from '../../utils/istDate';

const { Title, Text } = Typography;

export default function KhatabookPage() {
  const navigate = useNavigate();
  const currentYear = dayjs().year();
  const currentMonth = dayjs().month() + 1; // 1-12

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    totalUsers: 0,
    activeUsers: 0,
    totalAssignedExpenses: 0,
    totalAssignedAmount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Monthly / Yearly / All Time filter (matching Reports page)
  const [reportType, setReportType] = useState('MONTHLY'); // 'MONTHLY' | 'YEARLY' | 'ALL'
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);

  // Accordion expanded keys & per-user cached entries
  const [activeKeys, setActiveKeys] = useState([]);
  const [entriesByUser, setEntriesByUser] = useState({});
  const [loadingEntriesByUser, setLoadingEntriesByUser] = useState({});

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
        ...(search.trim() ? { search: search.trim() } : {}),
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
      try {
        const res = await listKhatabookUserEntries(userId, {
          ...periodParams,
          page: 1,
          pageSize: 200,
          sortBy: 'expenseDate',
          sortOrder: 'desc',
        });
        setEntriesByUser((prev) => ({ ...prev, [userId]: res.entries || [] }));
      } catch (err) {
        message.error(err?.response?.data?.error || 'Failed to load user entries');
      } finally {
        setLoadingEntriesByUser((prev) => ({ ...prev, [userId]: false }));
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
      mobileNumber: record.mobileNumber || '',
      address: record.address || '',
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
      title: 'Total Khatabook Users',
      value: summary.totalUsers,
      icon: <Users size={18} color="#4f46e5" />,
      bg: '#eef2ff',
    },
    {
      title: 'Assigned Expenses',
      value: summary.totalAssignedExpenses,
      icon: <Receipt size={18} color="#0284c7" />,
      bg: '#e0f2fe',
    },
    {
      title: 'Assigned Amount',
      value: formatCurrencyPrecise(summary.totalAssignedAmount),
      icon: <Wallet size={18} color="#059669" />,
      bg: '#ecfdf5',
    },
    {
      title: 'Total Active Users',
      value: summary.activeUsers,
      icon: <UserCheck size={18} color="#d97706" />,
      bg: '#fef3c7',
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

  const accordionItems = users.map((user) => {
    const userEntries = entriesByUser[user.id] || [];
    const isPanelLoading = Boolean(loadingEntriesByUser[user.id]);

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
            {user.mobileNumber && (
              <Text type="secondary" style={{ fontSize: 12.5 }}>
                <Phone size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                {user.mobileNumber}
              </Text>
            )}
            {user.address && (
              <Text type="secondary" style={{ fontSize: 12.5 }}>
                <MapPin size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                {user.address}
              </Text>
            )}
          </div>

          <Space
            size={12}
            wrap
            onClick={(e) => e.stopPropagation()}
          >
            <Tag color="blue" style={{ margin: 0, fontWeight: 600 }}>
              {user.totalEntries ?? 0} {user.totalEntries === 1 ? 'Entry' : 'Entries'}
            </Tag>
            <Text strong style={{ color: '#059669', fontSize: 14, minWidth: 95, textAlign: 'right' }}>
              {formatCurrencyPrecise(user.totalAmount ?? 0)}
            </Text>
            <Space size={4}>
              <Tooltip title="Open Full Khatabook Details">
                <Button
                  type="text"
                  size="small"
                  icon={<Eye size={15} />}
                  onClick={() => navigate(`/app/khatabook/${user.id}`)}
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
                  user.totalEntries > 0
                    ? 'Users with assigned entries cannot be deleted. Deactivate instead.'
                    : 'This will permanently delete this Khatabook user.'
                }
                okText="Delete"
                okButtonProps={{ danger: true, disabled: user.totalEntries > 0 }}
                onConfirm={() => handleDeleteUser(user)}
              >
                <Tooltip
                  title={
                    user.totalEntries > 0
                      ? 'Cannot delete user with assigned entries'
                      : 'Delete User'
                  }
                >
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<Trash2 size={15} />}
                    disabled={user.totalEntries > 0}
                  />
                </Tooltip>
              </Popconfirm>
            </Space>
          </Space>
        </div>
      ),
      children: isPanelLoading ? (
        <div style={{ padding: '24px 0', textAlign: 'center' }}>
          <Spin />
        </div>
      ) : (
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
            onChange={setReportType}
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
              onChange={setSelectedMonth}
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
              onChange={(date) => setSelectedYear(date ? date.year() : currentYear)}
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
      <Row gutter={[14, 14]}>
        {summaryCards.map((card) => (
          <Col xs={24} sm={12} lg={6} key={card.title}>
            <Card
              bordered={false}
              style={{
                borderRadius: 12,
                border: '1px solid #e2e8f0',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
              }}
              styles={{ body: { padding: '16px 18px' } }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text type="secondary" style={{ fontSize: 12, fontWeight: 600 }}>
                    {card.title}
                  </Text>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                    {card.value}
                  </div>
                </div>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: card.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {card.icon}
                </div>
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
              placeholder="Search user name, mobile, address..."
              prefix={<Search size={14} style={{ color: '#94a3b8' }} />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              allowClear
              style={{ width: 300, padding: '4px 12px' }}
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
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
          {loading && users.length === 0 ? (
            <div style={{ padding: '40px 0', textAlign: 'center' }}>
              <Spin />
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

          <Form.Item name="mobileNumber" label="Mobile Number">
            <Input placeholder="Optional mobile number" maxLength={20} />
          </Form.Item>

          <Form.Item name="address" label="Address">
            <Input.TextArea rows={2} placeholder="Optional address" maxLength={300} />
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
    </div>
  );
}
