import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Button, Card, Form, Input, Typography, theme } from 'antd'
import { useAuth } from '../shared/auth'

export function LoginPage() {
  const { user, loading, login } = useAuth()
  const { token } = theme.useToken()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!loading && user) {
    return <Navigate to="/" replace />
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: token.colorBgLayout,
        padding: 24,
      }}
    >
      <Card style={{ width: 380 }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>
          Вход
        </Typography.Title>
        <Form
          layout="vertical"
          requiredMark={false}
          onFinish={async (values: { username: string; password: string }) => {
            try {
              setSubmitting(true)
              setError(null)
              await login(values.username, values.password)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Не удалось войти')
            } finally {
              setSubmitting(false)
            }
          }}
        >
          <Form.Item
            label="Логин"
            name="username"
            rules={[{ required: true, message: 'Введите логин' }]}
          >
            <Input autoFocus autoComplete="username" />
          </Form.Item>
          <Form.Item
            label="Пароль"
            name="password"
            rules={[{ required: true, message: 'Введите пароль' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          {error && (
            <Typography.Paragraph type="danger" style={{ marginBottom: 12 }}>
              {error}
            </Typography.Paragraph>
          )}
          <Button type="primary" htmlType="submit" block loading={submitting || loading}>
            Войти
          </Button>
        </Form>
      </Card>
    </div>
  )
}
