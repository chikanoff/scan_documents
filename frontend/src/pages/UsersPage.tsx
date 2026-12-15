import { useCallback, useEffect, useState } from 'react'
import { Button, Form, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd'
import { api } from '../shared/api/client'
import type { AuthUser, UserRole } from '../shared/api/types'
import { useAuth } from '../shared/auth'

export function UsersPage() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<AuthUser[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [passwordFor, setPasswordFor] = useState<AuthUser | null>(null)
  const [nextPassword, setNextPassword] = useState('')
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setUsers(await api.listUsers())
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        setLoading(true)
        const rows = await api.listUsers()
        if (alive) setUsers(rows)
      } catch (error) {
        message.error(error instanceof Error ? error.message : 'Не удалось загрузить пользователей')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          Пользователи
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          Обычный пользователь видит только свои документы. Администратор видит все.
        </Typography.Paragraph>
      </div>

      <Form
        form={form}
        layout="inline"
        initialValues={{ role: 'user' }}
        onFinish={async (values: { username: string; password: string; role: UserRole }) => {
          try {
            setCreating(true)
            await api.createUser(values)
            message.success('Пользователь создан')
            form.resetFields()
            await load()
          } catch (error) {
            message.error(error instanceof Error ? error.message : 'Не удалось создать')
          } finally {
            setCreating(false)
          }
        }}
      >
        <Form.Item name="username" rules={[{ required: true, min: 3, message: 'Минимум 3 символа' }]}>
          <Input placeholder="Логин" autoComplete="off" />
        </Form.Item>
        <Form.Item name="password" rules={[{ required: true, min: 8, message: 'Минимум 8 символов' }]}>
          <Input.Password placeholder="Пароль" autoComplete="new-password" />
        </Form.Item>
        <Form.Item name="role">
          <Select
            style={{ width: 160 }}
            options={[
              { value: 'user', label: 'Пользователь' },
              { value: 'admin', label: 'Администратор' },
            ]}
          />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={creating}>
            Создать
          </Button>
        </Form.Item>
      </Form>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={users}
        pagination={false}
        columns={[
          { title: 'Логин', dataIndex: 'username' },
          {
            title: 'Роль',
            dataIndex: 'role',
            render: (role: UserRole) => (role === 'admin' ? 'Администратор' : 'Пользователь'),
          },
          {
            title: 'Статус',
            dataIndex: 'is_active',
            render: (active: boolean) => (
              <Tag color={active ? 'success' : 'default'}>{active ? 'Активен' : 'Отключён'}</Tag>
            ),
          },
          {
            title: '',
            key: 'actions',
            render: (_: unknown, row: AuthUser) => (
              <Space>
                <Button
                  disabled={row.id === me?.id}
                  onClick={async () => {
                    try {
                      await api.updateUser(row.id, { is_active: !row.is_active })
                      await load()
                    } catch (error) {
                      message.error(error instanceof Error ? error.message : 'Не удалось изменить')
                    }
                  }}
                >
                  {row.is_active ? 'Отключить' : 'Включить'}
                </Button>
                <Button
                  onClick={() => {
                    setPasswordFor(row)
                    setNextPassword('')
                  }}
                >
                  Новый пароль
                </Button>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={passwordFor ? `Пароль для ${passwordFor.username}` : 'Новый пароль'}
        open={passwordFor !== null}
        okText="Сохранить"
        cancelText="Отмена"
        onCancel={() => setPasswordFor(null)}
        onOk={async () => {
          if (!passwordFor) return
          if (nextPassword.length < 8) {
            message.error('Минимум 8 символов')
            return
          }
          try {
            await api.updateUser(passwordFor.id, { password: nextPassword })
            message.success('Пароль обновлён')
            setPasswordFor(null)
          } catch (error) {
            message.error(error instanceof Error ? error.message : 'Не удалось сменить пароль')
          }
        }}
      >
        <Input.Password
          value={nextPassword}
          onChange={(event) => setNextPassword(event.target.value)}
          placeholder="Новый пароль"
          autoComplete="new-password"
        />
      </Modal>
    </Space>
  )
}
