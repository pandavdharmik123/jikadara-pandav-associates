import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import { BookOpen, CheckCircle2, ExternalLink } from 'lucide-react';
import {
  assignExpenseToKhatabook,
  listKhatabookUsers,
} from '../../services/khatabook';
import { formatCurrencyPrecise } from '../../utils/currency';
import { formatISTDate } from '../../utils/istDate';

const { Text } = Typography;

/**
 * Reusable modal to assign an existing expense (OfficeLedgerEntry or GeneralExpense)
 * to an independent ACTIVE KhatabookUser, or inspect its existing assignment.
 */
export default function AssignToKhatabookModal({
  open,
  expense,
  existingAssignment = null,
  onClose,
  onAssigned,
}) {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (existingAssignment) return;

    let cancelled = false;
    setLoadingUsers(true);
    listKhatabookUsers({ status: 'ACTIVE' })
      .then((res) => {
        if (!cancelled) {
          setUsers(res.users || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          message.error('Failed to load active Khatabook users');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, existingAssignment, form]);

  const userOptions = useMemo(
    () =>
      users.map((u) => ({
        value: u.id,
        label: u.mobileNumber ? `${u.name} (${u.mobileNumber})` : u.name,
      })),
    [users]
  );

  const handleAssign = async () => {
    if (!expense?.id) return;
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const entry = await assignExpenseToKhatabook({
        sourceExpenseId: expense.id,
        sourceExpenseType: expense.sourceExpenseType || 'OFFICE_LEDGER',
        khatabookUserId: values.khatabookUserId,
      });
      message.success(
        `Expense assigned to ${entry?.khatabookUser?.name || 'Khatabook'} successfully`
      );
      onAssigned?.(entry);
      onClose?.();
    } catch (err) {
      if (err?.errorFields) return;
      message.error(
        err?.response?.data?.error || 'Failed to assign expense to Khatabook'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <Space size={8}>
          <BookOpen size={18} style={{ color: '#4f46e5' }} />
          <span>
            {existingAssignment
              ? 'Expense Already Assigned to Khatabook'
              : 'Assign Expense to Khatabook'}
          </span>
        </Space>
      }
      footer={
        existingAssignment
          ? [
              <Button key="close" onClick={onClose}>
                Close
              </Button>,
              <Button
                key="view"
                type="primary"
                icon={<ExternalLink size={14} />}
                onClick={() => {
                  onClose?.();
                  navigate(`/app/khatabook/${existingAssignment.khatabookUserId}`);
                }}
              >
                View Khatabook Entry
              </Button>,
            ]
          : [
              <Button key="cancel" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>,
              <Button
                key="assign"
                type="primary"
                loading={submitting}
                disabled={users.length === 0 && !loadingUsers}
                onClick={handleAssign}
              >
                Assign Expense
              </Button>,
            ]
      }
      destroyOnClose
    >
      {expense && (
        <Descriptions
          size="small"
          bordered
          column={1}
          style={{ marginBottom: 16, marginTop: 8 }}
        >
          <Descriptions.Item label="Expense Description">
            <Text strong>{expense.description || '-'}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="Expense Amount">
            <Text strong style={{ color: '#dc2626' }}>
              {formatCurrencyPrecise(expense.amount)}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="Expense Date">
            {expense.expenseDate ? formatISTDate(expense.expenseDate) : '-'}
          </Descriptions.Item>
        </Descriptions>
      )}

      {existingAssignment ? (
        <Alert
          type="success"
          showIcon
          icon={<CheckCircle2 size={16} />}
          message={
            <span>
              Assigned to{' '}
              <strong>{existingAssignment.khatabookUser?.name || 'Khatabook User'}</strong>
              {existingAssignment.khatabookUser?.mobileNumber
                ? ` (${existingAssignment.khatabookUser.mobileNumber})`
                : ''}
            </span>
          }
          description={
            <div style={{ marginTop: 4 }}>
              <div>
                <Tag color="green">Assigned</Tag>
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Duplicate assignments are prevented. You can view or manage this entry inside the user&apos;s Khatabook page.
              </Text>
            </div>
          }
        />
      ) : (
        <Form form={form} layout="vertical">
          {!loadingUsers && users.length === 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 14 }}
              message="No active Khatabook users found"
              description={
                <span>
                  Create an active user on the{' '}
                  <a
                    onClick={() => {
                      onClose?.();
                      navigate('/app/khatabook');
                    }}
                  >
                    Khatabook page
                  </a>{' '}
                  first.
                </span>
              }
            />
          )}

          <Form.Item
            name="khatabookUserId"
            label="Select Khatabook User"
            rules={[{ required: true, message: 'Please select a Khatabook user' }]}
          >
            <Select
              showSearch
              loading={loadingUsers}
              placeholder="Search and select an active Khatabook user..."
              optionFilterProp="label"
              options={userOptions}
            />
          </Form.Item>
        </Form>
      )}
    </Modal>
  );
}
