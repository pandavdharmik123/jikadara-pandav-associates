import { useEffect, useState } from 'react';
import {
  Button,
  DatePicker,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Typography,
  message,
} from 'antd';
import { IndianRupee } from 'lucide-react';
import { DATE_PICKER_FORMATS } from '../../utils/datePickerFormats';
import dayjs from 'dayjs';
import {
  createKhatabookPayment,
  updateKhatabookPayment,
} from '../../services/khatabook';
import { formatCurrencyPrecise } from '../../utils/currency';

const { Text } = Typography;

export const PAYMENT_MODE_OPTIONS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
];

export default function RecordPaymentModal({
  open,
  user,
  editingPayment = null,
  onClose,
  onSaved,
}) {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingPayment) {
      form.setFieldsValue({
        amount: editingPayment.amount,
        paymentDate: editingPayment.paymentDate ? dayjs(editingPayment.paymentDate) : dayjs(),
        paymentMode: editingPayment.paymentMode || 'CASH',
        reference: editingPayment.reference || '',
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        paymentDate: dayjs(),
        paymentMode: 'CASH',
      });
    }
  }, [open, editingPayment, form]);

  const handleSubmit = async () => {
    if (!user?.id) return;
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const payload = {
        amount: values.amount,
        paymentDate: values.paymentDate.format('YYYY-MM-DD'),
        paymentMode: values.paymentMode,
        reference: values.reference,
      };
      if (editingPayment) {
        await updateKhatabookPayment(editingPayment.id, payload);
        message.success('Payment updated successfully');
      } else {
        await createKhatabookPayment(user.id, payload);
        message.success(`Recorded payment for ${user.name}`);
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      if (err?.errorFields) return;
      message.error(err?.response?.data?.error || 'Failed to save payment');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingAmount = Number(user?.pendingAmount ?? 0);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <Space size={8}>
          <IndianRupee size={18} style={{ color: '#059669' }} />
          <span>
            {editingPayment
              ? `Edit Payment — ${user?.name || ''}`
              : `Record Payment — ${user?.name || ''}`}
          </span>
        </Space>
      }
      onOk={handleSubmit}
      okText={editingPayment ? 'Update Payment' : 'Save Payment'}
      cancelText="Cancel"
      confirmLoading={submitting}
      destroyOnClose
    >
      {user && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
            gap: 8,
            marginTop: 8,
            marginBottom: 16,
            padding: '10px 12px',
            background: '#f8fafc',
            borderRadius: 8,
            border: '1px solid #e2e8f0',
          }}
        >
          {Number(user.openingBalance ?? 0) !== 0 && (
            <div>
              <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                Carry Forward
              </Text>
              <Text strong style={{ color: '#d97706', fontSize: 14, whiteSpace: 'nowrap' }}>
                {formatCurrencyPrecise(user.openingBalance)}
              </Text>
            </div>
          )}
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              Assigned
            </Text>
            <Text strong style={{ fontSize: 14, whiteSpace: 'nowrap' }}>
              {formatCurrencyPrecise(user.totalAmount ?? 0)}
            </Text>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              Paid
            </Text>
            <Text strong style={{ color: '#059669', fontSize: 14, whiteSpace: 'nowrap' }}>
              {formatCurrencyPrecise(user.totalPaid ?? 0)}
            </Text>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              {pendingAmount < 0 ? 'Advance' : 'Pending'}
            </Text>
            <Text
              strong
              style={{
                color: pendingAmount > 0 ? '#dc2626' : '#059669',
                fontSize: 14,
                whiteSpace: 'nowrap',
              }}
            >
              {formatCurrencyPrecise(Math.abs(pendingAmount))}
            </Text>
          </div>
        </div>
      )}

      <Form form={form} layout="vertical">
        <Form.Item
          name="amount"
          label={
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span>Payment Amount (₹)</span>
              {!editingPayment && pendingAmount > 0 && (
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  onClick={() => form.setFieldValue('amount', pendingAmount)}
                >
                  Pay Full Pending ({formatCurrencyPrecise(pendingAmount)})
                </Button>
              )}
            </div>
          }
          rules={[
            { required: true, message: 'Enter payment amount' },
            {
              validator: (_, val) =>
                val && Number(val) > 0
                  ? Promise.resolve()
                  : Promise.reject(new Error('Amount must be greater than 0')),
            },
          ]}
        >
          <InputNumber
            style={{ width: '100%' }}
            min={0.01}
            precision={2}
            placeholder="e.g. 4000"
          />
        </Form.Item>

        <Form.Item
          name="paymentDate"
          label="Payment Date"
          rules={[{ required: true, message: 'Select payment date' }]}
        >
          <DatePicker style={{ width: '100%' }} format={DATE_PICKER_FORMATS} allowClear={false} />
        </Form.Item>

        <Form.Item name="paymentMode" label="Payment Mode" initialValue="CASH">
          <Select options={PAYMENT_MODE_OPTIONS} />
        </Form.Item>

        <Form.Item name="reference" label="Reference / UTR / Cheque No. (Optional)">
          <Input placeholder="Optional reference number" maxLength={120} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
