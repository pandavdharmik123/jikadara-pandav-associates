import React, { useState } from 'react';
import { Modal, Input, Button, List, Space, Popconfirm, Typography, message, Empty } from 'antd';
import { Plus, Edit, Trash2, Check, X, Users } from 'lucide-react';
import {
  useUpadUsers,
  useCreateUpadUser,
  useUpdateUpadUser,
  useDeleteUpadUser,
} from '../../hooks/useUpad';

const { Text } = Typography;

export default function ManageUpadUsersModal({ visible, onClose }) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  const { data: users = [], isLoading } = useUpadUsers();
  const createUser = useCreateUpadUser();
  const updateUser = useUpdateUpadUser();
  const deleteUser = useDeleteUpadUser();

  const handleAdd = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      message.warning('Please enter a user name');
      return;
    }
    try {
      await createUser.mutateAsync(trimmed);
      setNewName('');
      message.success('Upad user added');
    } catch (error) {
      message.error(error.response?.data?.error || 'Failed to add user');
    }
  };

  const handleSaveEdit = async (id) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      message.warning('User name cannot be empty');
      return;
    }
    try {
      await updateUser.mutateAsync({ id, name: trimmed });
      setEditingId(null);
      setEditingName('');
      message.success('Upad user updated');
    } catch (error) {
      message.error(error.response?.data?.error || 'Failed to update user');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteUser.mutateAsync(id);
      message.success('Upad user removed');
    } catch (error) {
      message.error(error.response?.data?.error || 'Failed to remove user');
    }
  };

  return (
    <Modal
      title={
        <Space>
          <Users size={18} />
          <span style={{ fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
            Upad Users (This Page Only)
          </span>
        </Space>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      width={500}
      destroyOnClose
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12.5 }}>
        Users added here are private to your Upad List page and do not affect any other module.
      </Text>

      <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
        <Input
          placeholder="Add new Upad user name..."
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onPressEnter={handleAdd}
          size="large"
        />
        <Button
          type="primary"
          size="large"
          icon={<Plus size={15} />}
          loading={createUser.isPending}
          onClick={handleAdd}
        >
          Add
        </Button>
      </Space.Compact>

      {users.length === 0 && !isLoading ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No Upad users yet. Add one above."
        />
      ) : (
        <List
          loading={isLoading}
          bordered
          size="small"
          dataSource={users}
          style={{ maxHeight: 320, overflowY: 'auto', borderRadius: 10 }}
          renderItem={(user) => {
            const isEditing = editingId === user.id;
            return (
              <List.Item
                actions={
                  isEditing
                    ? [
                        <Button
                          key="save"
                          type="text"
                          size="small"
                          icon={<Check size={14} style={{ color: '#16a34a' }} />}
                          loading={updateUser.isPending}
                          onClick={() => handleSaveEdit(user.id)}
                        />,
                        <Button
                          key="cancel"
                          type="text"
                          size="small"
                          icon={<X size={14} />}
                          onClick={() => {
                            setEditingId(null);
                            setEditingName('');
                          }}
                        />,
                      ]
                    : [
                        <Button
                          key="edit"
                          type="text"
                          size="small"
                          icon={<Edit size={14} />}
                          onClick={() => {
                            setEditingId(user.id);
                            setEditingName(user.name);
                          }}
                        />,
                        <Popconfirm
                          key="del"
                          title="Remove this user from Upad list?"
                          description="Existing Upad entries will remain intact."
                          onConfirm={() => handleDelete(user.id)}
                          okText="Remove"
                          okType="danger"
                        >
                          <Button
                            type="text"
                            danger
                            size="small"
                            icon={<Trash2 size={14} />}
                          />
                        </Popconfirm>,
                      ]
                }
              >
                {isEditing ? (
                  <Input
                    size="small"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onPressEnter={() => handleSaveEdit(user.id)}
                    autoFocus
                  />
                ) : (
                  <Text strong style={{ color: '#0f172a' }}>
                    {user.name}
                  </Text>
                )}
              </List.Item>
            );
          }}
        />
      )}
    </Modal>
  );
}
