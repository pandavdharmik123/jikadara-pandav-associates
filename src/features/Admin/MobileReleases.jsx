import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  Upload,
  message,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw, Smartphone, Trash2, UploadCloud } from 'lucide-react';
import dayjs from 'dayjs';
import api from '../../services/api';
import useTableQueryState, { useClampTablePage } from '../../hooks/useTableQueryState';

const { Title, Text } = Typography;

function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export default function MobileReleases() {
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadPercent, setUploadPercent] = useState(0);

  const releaseType = Form.useWatch('releaseType', form) || 'OTA';
  const { page, pageSize, setPage, getPaginationProps } = useTableQueryState({ defaultPageSize: 10 });

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['mobile-updates', 'admin-list'],
    queryFn: async () => {
      const res = await api.get('/mobile-updates');
      return res.data?.releases || [];
    },
  });

  useClampTablePage({
    page,
    pageSize,
    total: data?.length,
    isLoading,
    setPage,
  });

  const publishMutation = useMutation({
    mutationFn: async (values) => {
      const formData = new FormData();
      formData.append('releaseType', values.releaseType);
      formData.append('platform', values.releaseType === 'APK' ? 'android' : values.platform || 'all');
      formData.append('versionName', values.versionName.trim());
      formData.append('versionCode', String(values.versionCode || 1));
      formData.append('minNativeVersionCode', String(values.minNativeVersionCode || 1));
      formData.append('mandatory', String(Boolean(values.mandatory)));
      formData.append('releaseNotes', (values.releaseNotes || '').trim());
      if (values.externalUrl?.trim()) {
        formData.append('externalUrl', values.externalUrl.trim());
      }
      if (selectedFile) {
        formData.append('file', selectedFile);
      }

      const res = await api.post('/mobile-updates', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadPercent(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      return res.data;
    },
    onSuccess: () => {
      message.success('Mobile app update published. Users will receive it automatically in the app.');
      form.resetFields(['versionName', 'releaseNotes', 'externalUrl']);
      setSelectedFile(null);
      setUploadPercent(0);
      queryClient.invalidateQueries({ queryKey: ['mobile-updates'] });
    },
    onError: (err) => {
      setUploadPercent(0);
      message.error(err?.response?.data?.error || err?.message || 'Failed to publish update');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, patch }) => {
      const res = await api.patch(`/mobile-updates/${id}`, patch);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-updates'] });
    },
    onError: (err) => {
      message.error(err?.response?.data?.error || 'Update failed');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/mobile-updates/${id}`);
    },
    onSuccess: () => {
      message.success('Release deleted.');
      queryClient.invalidateQueries({ queryKey: ['mobile-updates'] });
    },
    onError: (err) => {
      message.error(err?.response?.data?.error || 'Delete failed');
    },
  });

  const handleFinish = (values) => {
    if (!selectedFile && !values.externalUrl?.trim()) {
      message.warning('Please attach a .zip / .apk file or provide an HTTPS download URL.');
      return;
    }
    publishMutation.mutate(values);
  };

  const columns = [
    {
      title: 'Version',
      key: 'version',
      render: (_, record) => (
        <Space direction="vertical" size={2}>
          <Space size={6}>
            <Text strong>v{record.versionName}</Text>
            <Tag color={record.releaseType === 'OTA' ? 'blue' : 'purple'}>{record.releaseType}</Tag>
            {record.mandatory ? <Tag color="red">Mandatory</Tag> : null}
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Build {record.versionCode}
            {record.releaseType === 'OTA' ? ` · Min native ${record.minNativeVersionCode}` : ''}
            {` · ${record.platform}`}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Package',
      key: 'package',
      render: (_, record) => (
        <Space direction="vertical" size={2}>
          <Text style={{ fontSize: 13 }}>{record.fileName}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {formatBytes(record.fileSize)}
            {record.checksum ? ` · SHA256 ${record.checksum.slice(0, 10)}...` : ''}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Notes',
      dataIndex: 'releaseNotes',
      key: 'releaseNotes',
      render: (notes) => (
        <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>
          {notes || '—'}
        </Text>
      ),
    },
    {
      title: 'Published',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (dt) => dayjs(dt).format('DD MMM YYYY, HH:mm'),
    },
    {
      title: 'Active',
      key: 'isActive',
      width: 90,
      render: (_, record) => (
        <Switch
          checked={record.isActive}
          size="small"
          onChange={(checked) =>
            toggleMutation.mutate({ id: record.id, patch: { isActive: checked } })
          }
        />
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 120,
      render: (_, record) => (
        <Space size={4}>
          {record.downloadUrl ? (
            <Button
              size="small"
              icon={<Download size={14} />}
              href={record.downloadUrl}
              target="_blank"
              rel="noreferrer"
              title="Download release"
            />
          ) : null}
          <Popconfirm
            title="Delete this release?"
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(record.id)}
          >
            <Button size="small" danger icon={<Trash2 size={14} />} title="Delete release" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: '8px 0' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Smartphone size={22} />
            Mobile App Updates
          </Title>
          <Text type="secondary">
            Publish over-the-air updates or Android APK releases directly to installed mobile apps.
          </Text>
        </div>
        <Button icon={<RefreshCw size={15} />} loading={isFetching} onClick={() => refetch()}>
          Refresh
        </Button>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="How updates reach your users without Google Play Store"
        description="Upload an OTA Web Bundle (.zip from `npm run release:zip`) for UI, form, or logic changes — the app downloads and applies it automatically in-app. Upload a signed release .apk only when native Android plugins or permissions change."
      />

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={9}>
          <Card title="Publish New Release" size="small">
            <Form
              form={form}
              layout="vertical"
              initialValues={{
                releaseType: 'OTA',
                platform: 'all',
                versionCode: 4,
                minNativeVersionCode: 4,
                mandatory: false,
              }}
              onFinish={handleFinish}
            >
              <Form.Item name="releaseType" label="Update Type" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'OTA', label: 'OTA Web Bundle (.zip) — Instant In-App Update' },
                    { value: 'APK', label: 'Android Package (.apk) — Native Installer' },
                  ]}
                />
              </Form.Item>

              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item
                    name="versionName"
                    label="Version (SemVer)"
                    rules={[
                      { required: true, message: 'Enter version e.g. 1.2.3' },
                      { pattern: /^\d+\.\d+\.\d+$/, message: 'Use X.Y.Z format' },
                    ]}
                  >
                    <Input placeholder="1.2.3" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="versionCode"
                    label="Build / Version Code"
                    rules={[{ required: true }]}
                  >
                    <InputNumber min={1} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>

              {releaseType === 'OTA' ? (
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item
                      name="minNativeVersionCode"
                      label="Min Native Build"
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item name="platform" label="Platform">
                      <Select
                        options={[
                          { value: 'all', label: 'Android & iOS' },
                          { value: 'android', label: 'Android only' },
                          { value: 'ios', label: 'iOS only' },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              ) : null}

              <Form.Item label={releaseType === 'OTA' ? 'OTA Bundle (.zip)' : 'Signed APK (.apk)'}>
                <Upload
                  maxCount={1}
                  accept={releaseType === 'OTA' ? '.zip' : '.apk'}
                  beforeUpload={(file) => {
                    setSelectedFile(file);
                    return false;
                  }}
                  onRemove={() => setSelectedFile(null)}
                  fileList={selectedFile ? [selectedFile] : []}
                >
                  <Button icon={<UploadCloud size={15} />} block>
                    Select {releaseType === 'OTA' ? '.zip bundle' : '.apk file'}
                  </Button>
                </Upload>
              </Form.Item>

              <Form.Item
                name="externalUrl"
                label="Or External HTTPS Download URL (optional)"
              >
                <Input placeholder="https://..." />
              </Form.Item>

              <Form.Item name="releaseNotes" label="What's new (shown to users)">
                <Input.TextArea rows={3} placeholder="Bug fixes and improvements..." />
              </Form.Item>

              <Form.Item name="mandatory" label="Mandatory Update" valuePropName="checked">
                <Switch />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                block
                loading={publishMutation.isPending}
                icon={<UploadCloud size={16} />}
              >
                {publishMutation.isPending && uploadPercent > 0
                  ? `Uploading (${uploadPercent}%)...`
                  : 'Publish Update'}
              </Button>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={15}>
          <Card title="Published Releases" size="small">
            <Table
              rowKey="id"
              loading={isLoading}
              dataSource={data || []}
              columns={columns}
              pagination={getPaginationProps({ showSizeChanger: true })}
              scroll={{ x: 640 }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
