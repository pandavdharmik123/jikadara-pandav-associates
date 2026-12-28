import React, { useEffect, useMemo } from 'react';
import { Modal, Form, Input, InputNumber, Select, DatePicker, message, Row, Col } from 'antd';
import { useUpdateTask } from '../../hooks/useTasks';
import { useDocumentTypes, useCreateDocumentType } from '../../hooks/useDocumentTypes';
import dayjs from 'dayjs';
import { DATE_PICKER_FORMATS, DATETIME_PICKER_FORMATS } from '../../utils/datePickerFormats';

export default function EditTaskModal({ visible, task, onClose }) {
  const [form] = Form.useForm();
  const updateTaskMutation = useUpdateTask();
  const createDocTypeMutation = useCreateDocumentType();
  const { data: documentTypes, isLoading: docTypesLoading } = useDocumentTypes();

  const watchedDocType = Form.useWatch('documentType', form);
  const watchedStatus = Form.useWatch('status', form);
  const isOtherSelected = watchedDocType === 'Other';

  const docTypeOptions = useMemo(() => {
    const list = (documentTypes || []).map((type) => ({
      label: type.name,
      value: type.name,
    }));
    list.push({ label: 'Other', value: 'Other' });
    return list;
  }, [documentTypes]);

  useEffect(() => {
    if (visible && task) {
      form.resetFields();
      const isKnown = documentTypes?.some((type) => type.name === task.documentType);
      const isCustom = !isKnown && !!task.documentType;

      form.setFieldsValue({
        documentType: isCustom ? 'Other' : task.documentType,
        customDocumentType: isCustom ? task.documentType : undefined,
        referenceName: task.referenceName || '',
        place: task.place || '',
        status: task.status || 'ACTIVE',
        rrNumber: task.rrNumber != null ? task.rrNumber : undefined,
        rrDate: task.rrDate ? dayjs(task.rrDate) : undefined,
        appointmentDate: task.appointmentDate ? dayjs(task.appointmentDate) : undefined,
        startDate: task.startDate ? dayjs(task.startDate) : dayjs(),
        completedDate: task.completedDate ? dayjs(task.completedDate) : dayjs(),
      });
    }
  }, [visible, task, form, documentTypes]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();

      const finalDocumentType = isOtherSelected
        ? values.customDocumentType
        : values.documentType;

      if (!finalDocumentType || !finalDocumentType.trim()) {
        message.error('Please specify a valid document type');
        return;
      }

      const trimmedType = finalDocumentType.trim();

      // If it's a custom type, persist it in the global DocumentType table
      if (isOtherSelected && documentTypes) {
        const exists = documentTypes.some(
          (dt) => dt.name.toLowerCase() === trimmedType.toLowerCase()
        );
        if (!exists) {
          try {
            await createDocTypeMutation.mutateAsync({ name: trimmedType });
          } catch (err) {
            console.error('Failed to save document type globally:', err);
          }
        }
      }

      const payload = {
        id: task.id,
        documentType: trimmedType,
        referenceName: values.referenceName ? values.referenceName.trim() : '',
        place: values.place ? values.place.trim() : '',
        status: values.status,
        rrNumber: values.rrNumber !== undefined && values.rrNumber !== null && values.rrNumber !== '' ? Number(values.rrNumber) : null,
        rrDate: values.rrDate ? values.rrDate.format('YYYY-MM-DD') : null,
        appointmentDate: values.appointmentDate ? values.appointmentDate.toISOString() : null,
        startDate: values.startDate ? values.startDate.format('YYYY-MM-DD') : undefined,
        completedDate: values.status === 'DONE' && values.completedDate ? values.completedDate.format('YYYY-MM-DD') : undefined,
      };

      await updateTaskMutation.mutateAsync(payload);
      message.success('Task details updated successfully');
      onClose();
    } catch (error) {
      if (error.name !== 'ValidationError') {
        console.error('Error updating task:', error);
        message.error(error.response?.data?.error || 'Failed to update task');
      }
    }
  };

  return (
    <Modal
      title="Edit Task Details"
      open={visible}
      onOk={handleSubmit}
      onCancel={onClose}
      confirmLoading={updateTaskMutation.isPending}
      okText="Save Changes"
      cancelText="Cancel"
      width={600}
    >
      <Form
        form={form}
        layout="vertical"
        name="editTaskForm"
        style={{ marginTop: 16 }}
      >
        <Form.Item label="Client">
          <Input
            value={task?.client?.name || task?.clientName || 'N/A'}
            disabled
            size="large"
            style={{ backgroundColor: '#f8fafc', color: '#475569' }}
          />
        </Form.Item>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="documentType"
              label="Document Type"
              rules={[{ required: true, message: 'Document type is required' }]}
            >
              <Select
                placeholder="Select document type"
                size="large"
                showSearch
                options={docTypeOptions}
                optionFilterProp="label"
                filterOption={(input, option) =>
                  (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                }
                loading={docTypesLoading}
              />
            </Form.Item>
          </Col>

          {isOtherSelected ? (
            <Col xs={24} sm={12}>
              <Form.Item
                name="customDocumentType"
                label="Custom Document Type"
                rules={[{ required: true, message: 'Please specify the document type' }]}
              >
                <Input placeholder="Enter custom document type" size="large" />
              </Form.Item>
            </Col>
          ) : (
            <Col xs={24} sm={12}>
              <Form.Item name="place" label="Place">
                <Input placeholder="e.g. Surat" size="large" />
              </Form.Item>
            </Col>
          )}
        </Row>

        {isOtherSelected && (
          <Row gutter={16}>
            <Col xs={24}>
              <Form.Item name="place" label="Place">
                <Input placeholder="e.g. Surat" size="large" />
              </Form.Item>
            </Col>
          </Row>
        )}

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="rrNumber" label="RR Number">
              <InputNumber
                placeholder="Enter RR Number"
                style={{ width: '100%' }}
                size="large"
                min={0}
                precision={0}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="rrDate" label="RR Date">
              <DatePicker
                placeholder="Select RR Date"
                style={{ width: '100%' }}
                size="large"
                format={DATE_PICKER_FORMATS}
                allowClear
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="startDate"
              label="Start Date"
              rules={[{ required: true, message: 'Start date is required' }]}
            >
              <DatePicker style={{ width: '100%' }} size="large" format={DATE_PICKER_FORMATS} allowClear={false} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="appointmentDate" label="Appointment Date & Time">
              <DatePicker
                showTime={{ format: 'hh:mm A', use12Hours: true }}
                placeholder="Select Appointment Date & Time"
                style={{ width: '100%' }}
                size="large"
                format={DATETIME_PICKER_FORMATS}
                allowClear
                onChange={(val) => {
                  form.setFieldsValue({ rrDate: val ? val.startOf('day') : null });
                }}
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="status"
              label="Status"
              rules={[{ required: true, message: 'Status is required' }]}
            >
              <Select
                size="large"
                options={[
                  { label: 'Active', value: 'ACTIVE' },
                  { label: 'In Progress', value: 'IN_PROGRESS' },
                  { label: 'Done', value: 'DONE' },
                ]}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="referenceName"
              label="Reference Name"
              tooltip="Enter if there is a reference person"
            >
              <Input placeholder="Enter Reference Name" size="large" />
            </Form.Item>
          </Col>
        </Row>

        {watchedStatus === 'DONE' && (
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="completedDate"
                label="Completion Date"
                rules={[{ required: true, message: 'Completion date is required when task is done' }]}
              >
                <DatePicker style={{ width: '100%' }} size="large" format={DATE_PICKER_FORMATS} allowClear={false} />
              </Form.Item>
            </Col>
          </Row>
        )}
      </Form>
    </Modal>
  );
}
