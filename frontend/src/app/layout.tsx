import { Link, Outlet } from 'react-router-dom'
import { Layout, Switch, Typography, Space, theme } from 'antd'
import { MoonOutlined, SunOutlined, FileTextOutlined } from '@ant-design/icons'
import { useThemeMode } from './theme'

const { Header, Content } = Layout

export function AppLayout() {
  const { mode, toggle } = useThemeMode()
  const { token } = theme.useToken()

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <Header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 28px',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          background: token.colorBgContainer,
        }}
      >
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Space>
            <FileTextOutlined style={{ color: token.colorPrimary, fontSize: 20 }} />
            <Typography.Title level={4} style={{ margin: 0, color: token.colorText }}>
              Оцифровка документов
            </Typography.Title>
          </Space>
        </Link>
        <Space>
          <SunOutlined />
          <Switch checked={mode === 'dark'} onChange={toggle} />
          <MoonOutlined />
        </Space>
      </Header>
      <Content style={{ padding: '28px 32px 48px', maxWidth: 1200, width: '100%', margin: '0 auto' }}>
        <Outlet />
      </Content>
    </Layout>
  )
}
