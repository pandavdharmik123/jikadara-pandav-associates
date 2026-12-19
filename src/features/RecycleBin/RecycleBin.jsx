import { useState, useMemo } from 'react';
import { Card, Typography, Table, Tag, Button, Space, Tabs, Input, Modal, Popconfirm, message, Badge } from 'antd';
import { Trash2, RotateCcw, Search, AlertTriangle, Calendar, User, CheckSquare, Receipt, Wallet, FileText, Files, GitFork, Zap, ClipboardList } from 'lucide-react';
import { useRecycleBin, useRestoreItem, usePermanentDeleteItem, useEmptyRecycleBin } from '../../hooks/useRecycleBin';
import { TableLoadingSkeleton } from '../../components/skeletons';
import EmptyState from '../../components/EmptyState';
import { formatCurrency } from '../../utils/currency';
import { formatISTDate } from '../../utils/istDate';
import useTableQueryState, { useClampTablePage } from '../../hooks/useTableQueryState';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

export default function RecycleBin() {
  const {
    page,
    pageSize,
    search: searchQuery,
    filters,
    setPage,
    setSearch: setSearchQuery,
    setFilter,
    getPaginationProps,
  } = useTableQueryState({
    defaultPageSize: 12,
    defaultFilters: { tab: 'ALL' },
  });
  const activeTab = filters.tab || 'ALL';

  const { data, isLoading } = useRecycleBin();
  const restoreMutation = useRestoreItem();
  const permanentDeleteMutation = usePermanentDeleteItem();
  const emptyRecycleBinMutation = useEmptyRecycleBin();

  const counts = data?.counts || {
    clients: 0,
    tasks: 0,
    transactions: 0,
    generalExpenses: 0,
    officeLedgerEntries: 0,
    upads: 0,
    invoices: 0,
    pedhinamus: 0,
    documentTypes: 0,
    verabillEntries: 0,
    nondhStatuses: 0,
    total: 0,
  };

  const rawData = data?.data || {
    clients: [],
    tasks: [],
    transactions: [],
    generalExpenses: [],
    officeLedgerEntries: [],
    upads: [],
    invoices: [],
    pedhinamus: [],
    documentTypes: [],
    verabillEntries: [],
    nondhStatuses: [],
  };

  // Format and flatten items with a unified schema
  const formattedItems = useMemo(() => {
    const list = [];

    // Clients
    (rawData.clients || []).forEach((c) => {
      list.push({
        id: c.id,
        type: 'CLIENT',
        typeName: 'Client',
        typeColor: 'blue',
        title: c.name,
        subtitle: c.mobileNumber ? `Mobile: ${c.mobileNumber}` : (c.referenceName ? `Ref: ${c.referenceName}` : ''),
        details: `${c._count?.tasks || 0} associated tasks`,
        deletedAt: c.deletedAt,
        amount: null,
      });
    });

    // Tasks
    (rawData.tasks || []).forEach((t) => {
      list.push({
        id: t.id,
        type: 'TASK',
        typeName: 'Task',
        typeColor: 'orange',
        title: t.documentType || 'Task',
        subtitle: t.client ? `Client: ${t.client.name}` : (t.clientName ? `Client: ${t.clientName}` : ''),
        details: t.place ? `Place: ${t.place}` : (t.referenceName ? `Ref: ${t.referenceName}` : ''),
        deletedAt: t.deletedAt,
        amount: Number(t.netAmount) || null,
      });
    });

    // Transactions
    (rawData.transactions || []).forEach((tr) => {
      list.push({
        id: tr.id,
        type: 'TRANSACTION',
        typeName: tr.type === 'INCOME' ? 'Income Transaction' : 'Expense Transaction',
        typeColor: tr.type === 'INCOME' ? 'green' : 'red',
        title: tr.description || (tr.type === 'INCOME' ? 'Income Entry' : 'Expense Entry'),
        subtitle: tr.task ? `Task: ${tr.task.documentType}` : (tr.clientName ? `Client: ${tr.clientName}` : ''),
        details: tr.documentType ? `Doc: ${tr.documentType}` : '',
        deletedAt: tr.deletedAt,
        amount: Number(tr.amount) || 0,
      });
    });

    // General Expenses
    (rawData.generalExpenses || []).forEach((ge) => {
      list.push({
        id: ge.id,
        type: 'GENERAL_EXPENSE',
        typeName: 'General Expense',
        typeColor: 'magenta',
        title: ge.description || 'General Expense',
        subtitle: `Date: ${dayjs(ge.date).format('DD/MM/YYYY')}`,
        details: '',
        deletedAt: ge.deletedAt,
        amount: Number(ge.amount) || 0,
      });
    });

    // Office Ledger
    (rawData.officeLedgerEntries || []).forEach((entry) => {
      const isIncome = entry.entryType === 'INCOME';
      list.push({
        id: entry.id,
        type: 'OFFICE_LEDGER',
        typeName: isIncome ? 'Office Income' : 'Office Expense',
        typeColor: isIncome ? 'green' : 'volcano',
        title:
          !isIncome && entry.expenseType
            ? [entry.expenseType, entry.details].filter(Boolean).join(' - ')
            : entry.details || 'Office Ledger Entry',
        subtitle: `${isIncome ? 'Income' : 'Expense'} • Date: ${formatISTDate(entry.entryDate)}`,
        details: '',
        deletedAt: entry.deletedAt,
        amount: Number(entry.amount) || 0,
      });
    });

    // Upads
    (rawData.upads || []).forEach((u) => {
      list.push({
        id: u.id,
        type: 'UPAD',
        typeName: 'Upad',
        typeColor: 'purple',
        title: u.userName ? `Upad - ${u.userName}` : 'Upad Entry',
        subtitle: u.description || '',
        details: `Date: ${dayjs(u.date).format('DD/MM/YYYY')}`,
        deletedAt: u.deletedAt,
        amount: Number(u.amount) || 0,
      });
    });

    // Invoices
    (rawData.invoices || []).forEach((inv) => {
      list.push({
        id: inv.id,
        type: 'INVOICE',
        typeName: 'Invoice',
        typeColor: 'cyan',
        title: inv.invoiceNo ? `Invoice #${inv.invoiceNo}` : 'Invoice',
        subtitle: inv.clientName ? `Client: ${inv.clientName}` : '',
        details: `Date: ${dayjs(inv.date).format('DD/MM/YYYY')}`,
        deletedAt: inv.deletedAt,
        amount: Number(inv.total) || 0,
      });
    });

    // Pedhinamu Drafts
    (rawData.pedhinamus || []).forEach((p) => {
      list.push({
        id: p.id,
        type: 'PEDHINAMU',
        typeName: 'Pedhinamu',
        typeColor: 'gold',
        title: p.title || 'Untitled Pedhinamu',
        subtitle: p.applicantName ? `Applicant: ${p.applicantName}` : '',
        details: p.deceasedName ? `Deceased: ${p.deceasedName}` : '',
        deletedAt: p.deletedAt,
        amount: null,
      });
    });

    // Document Types
    (rawData.documentTypes || []).forEach((dt) => {
      list.push({
        id: dt.id,
        type: 'DOCUMENT_TYPE',
        typeName: 'Document Type',
        typeColor: 'geekblue',
        title: dt.name,
        subtitle: 'Configuration entry',
        details: '',
        deletedAt: dt.deletedAt,
        amount: null,
      });
    });

    // Verabill Entries
    (rawData.verabillEntries || []).forEach((vb) => {
      list.push({
        id: vb.id,
        type: 'VERABILL',
        typeName: 'Verabill / Light Bill',
        typeColor: 'volcano',
        title: vb.clientName,
        subtitle: vb.property ? `Property: ${vb.property}` : (vb.workDescription ? `Work: ${vb.workDescription}` : ''),
        details: vb.workType ? `Type: ${vb.workType}` : '',
        deletedAt: vb.deletedAt,
        amount: null,
      });
    });

    // Nondh Status Entries
    (rawData.nondhStatuses || []).forEach((nd) => {
      list.push({
        id: nd.id,
        type: 'NONDH',
        typeName: 'Nondh Status',
        typeColor: 'purple',
        title: nd.partyName || `Entry #${nd.number}`,
        subtitle: nd.placeName ? `Place: ${nd.placeName}` : (nd.documentType ? `Doc: ${nd.documentType}` : ''),
        details: nd.nondhNumber ? `Nondh No: ${nd.nondhNumber}` : `Status: ${nd.status}`,
        deletedAt: nd.deletedAt,
        amount: nd.vahivatFee ? Number(nd.vahivatFee) : null,
      });
    });

    // Sort by deletedAt desc
    return list.sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0));
  }, [rawData]);

  // Filter items by active tab and search text
  const filteredItems = useMemo(() => {
    return formattedItems.filter((item) => {
      if (activeTab !== 'ALL' && item.type !== activeTab) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchTitle = item.title?.toLowerCase().includes(query);
        const matchSub = item.subtitle?.toLowerCase().includes(query);
        const matchDetails = item.details?.toLowerCase().includes(query);
        const matchType = item.typeName?.toLowerCase().includes(query);
        return matchTitle || matchSub || matchDetails || matchType;
      }
      return true;
    });
  }, [formattedItems, activeTab, searchQuery]);

  useClampTablePage({
    page,
    pageSize,
    total: filteredItems.length,
    isLoading,
    setPage,
  });

  const handleRestore = async (item) => {
    try {
      await restoreMutation.mutateAsync({ type: item.type, id: item.id });
      message.success(`${item.typeName} restored successfully`);
    } catch (error) {
      console.error('Restore error:', error);
      message.error(error.response?.data?.error || 'Failed to restore item');
    }
  };

  const handlePermanentDelete = async (item) => {
    try {
      await permanentDeleteMutation.mutateAsync({ type: item.type, id: item.id });
      message.success(`${item.typeName} permanently deleted`);
    } catch (error) {
      console.error('Delete error:', error);
      message.error(error.response?.data?.error || 'Failed to delete item');
    }
  };

  const handleEmptyRecycleBin = () => {
    const categoryName = activeTab === 'ALL' ? 'all' : activeTab.toLowerCase().replace('_', ' ');
    Modal.confirm({
      title: 'Empty Recycle Bin?',
      icon: <AlertTriangle size={24} color="#ef4444" />,
      content: (
        <div>
          <p>Are you sure you want to permanently delete {categoryName} items in the Recycle Bin?</p>
          <Text type="danger" strong>This action is irreversible and all selected records will be permanently removed.</Text>
        </div>
      ),
      okText: 'Yes, Empty Permanently',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        try {
          await emptyRecycleBinMutation.mutateAsync({ category: activeTab });
          message.success('Recycle bin emptied successfully');
        } catch (error) {
          console.error('Empty recycle bin error:', error);
          message.error(error.response?.data?.error || 'Failed to empty recycle bin');
        }
      },
    });
  };

  const columns = [
    {
      title: 'Item & Details',
      key: 'item',
      render: (_, item) => (
        <div>
          <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '14px' }}>
            {item.title}
          </div>
          {item.subtitle && (
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {item.subtitle}
            </div>
          )}
          {item.details && (
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '1px' }}>
              {item.details}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Type',
      dataIndex: 'typeName',
      key: 'type',
      width: 160,
      render: (typeName, item) => (
        <Tag color={item.typeColor} style={{ borderRadius: '12px', padding: '2px 10px', fontWeight: 600 }}>
          {typeName}
        </Tag>
      ),
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      width: 140,
      align: 'right',
      render: (amount) => (
        amount !== null && amount !== undefined ? (
          <Text style={{ fontWeight: 700, color: '#4f46e5', fontSize: '13px' }}>
            {formatCurrency(amount)}
          </Text>
        ) : (
          <Text type="secondary">-</Text>
        )
      ),
    },
    {
      title: 'Deleted On',
      dataIndex: 'deletedAt',
      key: 'deletedAt',
      width: 170,
      render: (date) => (
        <Space size="small">
          <Calendar size={13} style={{ color: '#94a3b8' }} />
          <Text style={{ fontSize: '12px', color: '#475569' }}>
            {date ? dayjs(date).format('DD/MM/YYYY, hh:mm A') : '-'}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 140,
      align: 'center',
      render: (_, item) => (
        <Space size="small">
          <Button
            type="primary"
            ghost
            size="small"
            icon={<RotateCcw size={14} />}
            onClick={() => handleRestore(item)}
            loading={restoreMutation.isPending}
            style={{ borderRadius: '6px', fontWeight: 600, fontSize: '12px' }}
          >
            Restore
          </Button>

          <Popconfirm
            title="Delete permanently?"
            description="Are you sure you want to permanently delete this item? This action cannot be undone."
            onConfirm={() => handlePermanentDelete(item)}
            okText="Yes, Delete"
            cancelText="Cancel"
            okButtonProps={{ danger: true }}
          >
            <Button
              type="text"
              danger
              size="small"
              icon={<Trash2 size={15} />}
              title="Delete permanently"
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const tabItems = [
    {
      key: 'ALL',
      label: (
        <Space size="small">
          <span>All Items</span>
          <Badge count={counts.total} overflowCount={999} style={{ backgroundColor: '#6366f1' }} />
        </Space>
      ),
    },
    {
      key: 'CLIENT',
      label: (
        <Space size="small">
          <User size={14} />
          <span>Clients</span>
          <Badge count={counts.clients} overflowCount={999} style={{ backgroundColor: '#3b82f6' }} />
        </Space>
      ),
    },
    {
      key: 'TASK',
      label: (
        <Space size="small">
          <CheckSquare size={14} />
          <span>Tasks</span>
          <Badge count={counts.tasks} overflowCount={999} style={{ backgroundColor: '#f97316' }} />
        </Space>
      ),
    },
    {
      key: 'TRANSACTION',
      label: (
        <Space size="small">
          <Receipt size={14} />
          <span>Transactions</span>
          <Badge count={counts.transactions} overflowCount={999} style={{ backgroundColor: '#10b981' }} />
        </Space>
      ),
    },
    {
      key: 'GENERAL_EXPENSE',
      label: (
        <Space size="small">
          <Receipt size={14} />
          <span>General Expenses</span>
          <Badge count={counts.generalExpenses} overflowCount={999} style={{ backgroundColor: '#d946ef' }} />
        </Space>
      ),
    },
    {
      key: 'OFFICE_LEDGER',
      label: (
        <Space size="small">
          <Receipt size={14} />
          <span>Office Ledger</span>
          <Badge count={counts.officeLedgerEntries} overflowCount={999} style={{ backgroundColor: '#f97316' }} />
        </Space>
      ),
    },
    {
      key: 'UPAD',
      label: (
        <Space size="small">
          <Wallet size={14} />
          <span>Upad</span>
          <Badge count={counts.upads} overflowCount={999} style={{ backgroundColor: '#8b5cf6' }} />
        </Space>
      ),
    },
    {
      key: 'INVOICE',
      label: (
        <Space size="small">
          <FileText size={14} />
          <span>Invoices</span>
          <Badge count={counts.invoices} overflowCount={999} style={{ backgroundColor: '#06b6d4' }} />
        </Space>
      ),
    },
    {
      key: 'PEDHINAMU',
      label: (
        <Space size="small">
          <GitFork size={14} />
          <span>Pedhinamu</span>
          <Badge count={counts.pedhinamus} overflowCount={999} style={{ backgroundColor: '#eab308' }} />
        </Space>
      ),
    },
    {
      key: 'DOCUMENT_TYPE',
      label: (
        <Space size="small">
          <Files size={14} />
          <span>Document Types</span>
          <Badge count={counts.documentTypes} overflowCount={999} style={{ backgroundColor: '#64748b' }} />
        </Space>
      ),
    },
    {
      key: 'VERABILL',
      label: (
        <Space size="small">
          <Zap size={14} />
          <span>Verabill</span>
          <Badge count={counts.verabillEntries} overflowCount={999} style={{ backgroundColor: '#f97316' }} />
        </Space>
      ),
    },
    {
      key: 'NONDH',
      label: (
        <Space size="small">
          <ClipboardList size={14} />
          <span>Nondh Status</span>
          <Badge count={counts.nondhStatuses} overflowCount={999} style={{ backgroundColor: '#8b5cf6' }} />
        </Space>
      ),
    },
  ];

  return (
    <div className="advocate-module" style={{ paddingBottom: 40 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <Title level={2} style={{ margin: 0, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.5px' }}>
            Recycle Bin
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Restore deleted clients, tasks, expenses, and records or delete them permanently.
          </Text>
        </div>

        <Space size="middle" wrap>
          <Input
            prefix={<Search size={15} style={{ color: '#94a3b8' }} />}
            placeholder="Search deleted items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value, { replace: true })}
            style={{ width: 220, borderRadius: '8px' }}
            allowClear
          />

          {counts.total > 0 && (
            <Button
              danger
              type="primary"
              icon={<Trash2 size={16} />}
              onClick={handleEmptyRecycleBin}
              loading={emptyRecycleBinMutation.isPending}
              style={{
                borderRadius: '8px',
                height: 38,
                fontWeight: 600,
                boxShadow: '0 4px 12px rgba(239, 68, 68, 0.25)',
              }}
            >
              Empty Recycle Bin
            </Button>
          )}
        </Space>
      </div>

      {/* Tabs & Table */}
      <Card
        bordered={false}
        style={{
          borderRadius: 16,
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
        }}
        styles={{ body: { padding: '16px 20px 24px' } }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={(tab) => setFilter('tab', tab)}
          items={tabItems}
          style={{ marginBottom: 12 }}
        />

        {isLoading ? (
          <TableLoadingSkeleton rows={7} columns={5} />
        ) : filteredItems.length === 0 ? (
          <div style={{ padding: '40px 0' }}>
            <EmptyState
              title={
                searchQuery
                  ? 'No matching deleted items found'
                  : 'Recycle Bin is empty'
              }
              description={
                searchQuery
                  ? 'Try searching with a different keyword.'
                  : 'Items you delete from Clients, Tasks, Expenses, Upad, or Settings will appear here.'
              }
            />
          </div>
        ) : (
          <Table
            className="modern-dashboard-table"
            columns={columns}
            dataSource={filteredItems}
            rowKey={(r) => `${r.type}-${r.id}`}
            pagination={getPaginationProps({ showSizeChanger: true })}
            size="middle"
          />
        )}
      </Card>
    </div>
  );
}
