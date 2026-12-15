import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Form, Input, Modal, Select, Table, message } from 'antd'
import type { TableColumnsType } from 'antd'
import {
  CheckCircleOutlined,
  KeyOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { api } from '../shared/api/client'
import type { AuthUser, UserRole } from '../shared/api/types'
import { useAuth } from '../shared/auth'
import { PageHeader } from '../shared/ui/PageHeader'
import { Pill } from '../shared/ui/Pill'
import { StatCard } from '../shared/ui/StatCard'

export function UsersPage() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<AuthUser[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [passwordFor, setPasswordFor] = useState<AuthUser | null>(null)
  const [nextPassword, setNextPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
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

  const counts = useMemo(
    () => ({
      total: users.length,
      active: users.filter((user) => user.is_active).length,
      admins: users.filter((user) => user.role === 'admin').length,
    }),
    [users],
  )

  const onCreate = async (values: { username: string; password: string; role: UserRole }) => {
    try {
      setCreating(true)
      await api.createUser(values)
      message.success('Пользователь создан')
      form.resetFields()
      setCreateOpen(false)
      await load()
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось создать')
    } finally {
      setCreating(false)
    }
  }

  const toggleActive = async (row: AuthUser) => {
    try {
      await api.updateUser(row.id, { is_active: !row.is_active })
      await load()
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось изменить')
    }
  }

  const onSavePassword = async () => {
    if (!passwordFor) return
    if (nextPassword.length < 8) {
      message.error('Минимум 8 символов')
      return
    }
    try {
      setSavingPassword(true)
      await api.updateUser(passwordFor.id, { password: nextPassword })
      message.success('Пароль обновлён')
      setPasswordFor(null)
      setNextPassword('')
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось сменить пароль')
    } finally {
      setSavingPassword(false)
    }
  }

  const columns: TableColumnsType<AuthUser> = [
    {
      title: 'Пользователь',
      dataIndex: 'username',
      render: (name: string, row) => (
        <div className="user-cell">
          <span className="user-cell__avatar">{name.slice(0, 1)}</span>
          <div>
            <div className="user-cell__name">
              {name}
              {row.id === me?.id ? ' (вы)' : ''}
            </div>
            <div className="user-cell__meta">
              {row.role === 'admin' ? 'Администратор' : 'Пользователь'}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Роль',
      dataIndex: 'role',
      width: 180,
      render: (role: UserRole) => (
        <Pill tone={role === 'admin' ? 'active' : 'neutral'} dot={false}>
          {role === 'admin' ? 'Администратор' : 'Пользователь'}
        </Pill>
      ),
    },
    {
      title: 'Статус',
      dataIndex: 'is_active',
      width: 150,
      render: (active: boolean) => (
        <Pill tone={active ? 'success' : 'neutral'}>{active ? 'Активен' : 'Отключён'}</Pill>
      ),
    },
    {
      title: 'Создан',
      dataIndex: 'created_at',
      width: 150,
      render: (value: string) => dayjs(value).format('DD.MM.YYYY'),
    },
    {
      title: '',
      key: 'actions',
      width: 230,
      render: (_: unknown, row) => (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button
            size="small"
            icon={row.is_active ? <StopOutlined /> : <CheckCircleOutlined />}
            disabled={row.id === me?.id}
            onClick={() => toggleActive(row)}
          >
            {row.is_active ? 'Отключить' : 'Включить'}
          </Button>
          <Button
            size="small"
            icon={<KeyOutlined />}
            onClick={() => {
              setPasswordFor(row)
              setNextPassword('')
            }}
          >
            Пароль
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Администрирование"
        title="Пользователи"
        subtitle="Управляйте доступом: создавайте учётные записи, включайте и отключайте пользователей, сбрасывайте пароли."
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
            Добавить пользователя
          </Button>
        }
      />

      <div className="stat-grid stat-grid--3">
        <StatCard
          label="Всего"
          value={counts.total}
          icon={<TeamOutlined />}
          tone="neutral"
          hint="учётных записей"
        />
        <StatCard
          label="Активные"
          value={counts.active}
          icon={<CheckCircleOutlined />}
          tone="success"
          hint="могут войти"
        />
        <StatCard
          label="Администраторы"
          value={counts.admins}
          icon={<SafetyCertificateOutlined />}
          tone="active"
          hint="полный доступ"
        />
      </div>

      <div className="panel panel--table fade-up">
        <Table<AuthUser>
          className="doc-table"
          rowKey="id"
          loading={loading}
          dataSource={users}
          columns={columns}
          pagination={false}
          scroll={{ x: 760 }}
        />
      </div>

      <Modal
        title="Добавить пользователя"
        open={createOpen}
        onCancel={() => {
          setCreateOpen(false)
          form.resetFields()
        }}
        onOk={() => form.submit()}
        okText="Создать"
        cancelText="Отмена"
        confirmLoading={creating}
        destroyOnHidden
      >
        <p className="modal-intro">
          Новый пользователь сможет войти сразу после создания. Пароль передайте ему лично.
        </p>
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={{ role: 'user' }}
          onFinish={onCreate}
        >
          <Form.Item
            label="Логин"
            name="username"
            rules={[{ required: true, min: 3, message: 'Минимум 3 символа' }]}
          >
            <Input placeholder="Например, ivanov" autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="Пароль"
            name="password"
            rules={[{ required: true, min: 8, message: 'Минимум 8 символов' }]}
          >
            <Input.Password placeholder="Минимум 8 символов" autoComplete="new-password" />
          </Form.Item>
          <Form.Item label="Роль" name="role">
            <Select
              options={[
                { value: 'user', label: 'Пользователь' },
                { value: 'admin', label: 'Администратор' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={passwordFor ? `Новый пароль для ${passwordFor.username}` : 'Новый пароль'}
        open={passwordFor !== null}
        onCancel={() => {
          setPasswordFor(null)
          setNextPassword('')
        }}
        onOk={onSavePassword}
        okText="Сохранить"
        cancelText="Отмена"
        confirmLoading={savingPassword}
      >
        <p className="modal-intro">
          Пароль должен содержать минимум 8 символов. Пользователю нужно будет войти заново.
        </p>
        <Input.Password
          value={nextPassword}
          onChange={(event) => setNextPassword(event.target.value)}
          placeholder="Новый пароль"
          autoComplete="new-password"
        />
      </Modal>
    </div>
  )
}
