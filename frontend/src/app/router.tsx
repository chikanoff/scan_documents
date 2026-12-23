import { Navigate, Route, Routes } from 'react-router-dom'
import { FileTextOutlined } from '@ant-design/icons'
import { AppLayout } from './layout'
import { DocumentsPage } from '../pages/DocumentsPage'
import { DocumentDetailPage } from '../pages/DocumentDetailPage'
import { LoginPage } from '../pages/LoginPage'
import { ReviewPage } from '../pages/ReviewPage'
import { UsersPage } from '../pages/UsersPage'
import { useAuth } from '../shared/auth'

function RequireAuth() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="boot">
        <div className="boot__inner">
          <span className="boot__mark">
            <FileTextOutlined />
          </span>
          <span>Загрузка…</span>
        </div>
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  return <AppLayout />
}

function RequireAdmin() {
  const { user } = useAuth()
  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />
  }
  return <UsersPage />
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<DocumentsPage />} />
        <Route path="/documents/:id" element={<DocumentDetailPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/users" element={<RequireAdmin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
