import React, { useEffect, useState } from 'react';
import { Modal, Form, Input, DatePicker, Select, Button, Divider, Space, message, Row, Col } from 'antd';
import { Plus } from 'lucide-react';
import { useCreateUpad, useUpdateUpad, useUpadUsers, useCreateUpadUser } from '../../hooks/useUpad';
import dayjs from 'dayjs';
import { DATE_PICKER_FORMATS } from '../../utils/datePickerFormats';

export default function AddEditUpadModal({ visible, record, onClose }) {
  const [form] = Form.useForm();
  const isEditing = Boolean(record);
  const [quickUserName, setQuickUserName] = useState('');

  const { data: upadUsers = [], isLoading: usersLoading } = useUpadUsers();
  const createUserMutation = useCreateUpadUser();
  const createMutation = useCreateUpad();
  const updateMutation = useUpdateUpad();

  useEffect(() => {
    if (visible) {
      form.resetFields();
      setQuickUserName('');
      if (record) {
        const matched = upadUsers.find(
          (u) =>
            (record.upadUserId && u.id === record.upadUserId) ||
            u.name.toLowerCase() === String(record.userName || '').trim().toLowerCase()
        );
        form.setFieldsValue({
          date: record.date ? dayjs(record.date) : dayjs(),
          upadUserId: matched ? matched.id : undefined,
          userName: record.userName || '',
          description: record.description || '',
          amount: record.amount,
        });
      } else {
        form.setFieldsValue({
          date: dayjs(),
        });
      }
    }
  }, [visible, record, form, upadUsers]);

  const handleQuickAddUser = async (e) => {
    e?.preventDefault?.();
    const trimmed = quickUserName.trim();
    if (!trimmed) return;
    try {
      const created = await createUserMutation.mutateAsync(trimmed);
      setQuickUserName('');
      form.setFieldsValue({ upadUserId: created.id, userName: created.name });
      message.success(`Added user "${created.name}"`);
    } catch (error) {
      message.error(error.response?.data?.error || 'Failed to add user');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const selected = upadUsers.find((u) => u.id === values.upadUserId);

      const payload = {
        date: values.date.format('YYYY-MM-DD'),
        upadUserId: selected ? selected.id : undefined,
        userName: (selected ? selected.name : values.userName || '').trim(),
        description: values.description.trim(),
        amount: Number(values.amount),
      };

      if (isEditing) {
        await updateMutation.mutateAsync({ id: record.id, ...payload });
        message.success('Upad entry updated successfully');
      } else {
        await createMutation.mutateAsync(payload);
        message.success('Upad entry added successfully');
      }

      onClose();
    } catch (error) {
      if (error.name !== 'ValidationError') {
        console.error('Upad submit error:', error);
        message.error(error.response?.data?.error || error.message || 'Failed to save Upad');
      }
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Modal
      title={
        <span style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
          {isEditing ? 'Edit Upad' : 'Add Upad'}
        </span>
      }
      open={visible}
      onOk={handleSubmit}
      onCancel={onClose}
      confirmLoading={isPending}
      okText={isEditing ? 'Save Changes' : 'Save'}
      cancelText="Cancel"
      width={560}
      destroyOnClose
    >
      <Form
        form={form}
        layout="vertical"
        name="upadForm"
        style={{ marginTop: 20 }}
      >
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="date"
              label={<span style={{ fontWeight: 600 }}>Date</span>}
              rules={[{ required: true, message: 'Please select date' }]}
            >
              <DatePicker
                style={{ width: '100%' }}
                size="large"
                format={DATE_PICKER_FORMATS}
                allowClear={false}
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={12}>
            <Form.Item
              name="upadUserId"
              label={<span style={{ fontWeight: 600 }}>User</span>}
              rules={[{ required: true, message: 'Please select a user' }]}
            >
              <Select
                size="large"
                showSearch
                loading={usersLoading}
                placeholder="Select Upad user"
                optionFilterProp="label"
                options={upadUsers.map((u) => ({ value: u.id, label: u.name }))}
                onChange={(val) => {
                  const found = upadUsers.find((u) => u.id === val);
                  if (found) form.setFieldValue('userName', found.name);
                }}
                popupRender={(menu) => (
                  <>
                    {menu}
                    <Divider style={{ margin: '8px 0' }} />
                    <Space style={{ padding: '0 8px 4px', width: '100%' }}>
                      <Input
                        placeholder="New user name"
                        value={quickUserName}
                        onChange={(e) => setQuickUserName(e.target.value)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') handleQuickAddUser(e);
                        }}
                      />
                      <Button
                        type="primary"
                        icon={<Plus size={14} />}
                        loading={createUserMutation.isPending}
                        onClick={handleQuickAddUser}
                      >
                        Add
                      </Button>
                    </Space>
                  </>
                )}
              />
            </Form.Item>
            <Form.Item name="userName" hidden>
              <Input />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="amount"
          label={<span style={{ fontWeight: 600 }}>Amount</span>}
          rules={[
            { required: true, message: 'Please enter amount' },
            {
              validator(_, value) {
                if (value && (isNaN(value) || Number(value) <= 0)) {
                  return Promise.reject(new Error('Amount must be greater than 0'));
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <Input
            type="number"
            prefix={<span style={{ fontWeight: 700, color: '#4f46e5' }}>₹</span>}
            placeholder="0.00"
            size="large"
            min="1"
            step="any"
          />
        </Form.Item>

        <Form.Item
          name="description"
          label={<span style={{ fontWeight: 600 }}>Description / Reason</span>}
          rules={[{ required: true, message: 'Please enter description' }]}
        >
          <Input.TextArea
            placeholder="Enter withdrawal details or reason (e.g. Personal withdrawal, Advance)"
            rows={3}
            size="large"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
