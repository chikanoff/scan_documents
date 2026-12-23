import { friendlyError } from '../friendlyError'
import type {
  AuthUser,
  DocumentDetail,
  DocumentListItem,
  DocumentProgress,
  HealthOut,
  UserRole,
} from './types'

async function fail(response: Response): Promise<never> {
  let detail: string | null = null
  try {
    const data = (await response.json()) as { detail?: unknown }
    detail = typeof data.detail === 'string' ? data.detail : null
  } catch {
    /* ignore */
  }
  throw new Error(friendlyError(detail, response.status))
}

function downloadName(header: string | null): string {
  const starred = header?.match(/filename\*=UTF-8''([^;]+)/i)
  if (starred?.[1]) {
    try {
      return decodeURIComponent(starred[1])
    } catch {
      return starred[1]
    }
  }
  const plain = header?.match(/filename="([^"]+)"/i)
  return plain?.[1] || 'документы.zip'
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, { ...init, credentials: 'include' })
  } catch {
    throw new Error('Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.')
  }
  if (!response.ok) {
    await fail(response)
  }
  if (response.status === 204) {
    return undefined as T
  }
  return response.json() as Promise<T>
}

export const api = {
  health: () => request<HealthOut>('/api/health'),
  me: () => request<AuthUser>('/api/auth/me'),
  login: (username: string, password: string) =>
    request<AuthUser>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  listUsers: () => request<AuthUser[]>('/api/users'),
  createUser: (body: { username: string; password: string; role: UserRole }) =>
    request<AuthUser>('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateUser: (id: string, body: { is_active?: boolean; password?: string }) =>
    request<AuthUser>(`/api/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  listDocuments: () => request<DocumentListItem[]>('/api/documents'),
  listProgress: () => request<DocumentProgress[]>('/api/documents/progress'),
  getDocument: (id: string) => request<DocumentDetail>(`/api/documents/${id}`),
  uploadDocuments: async (files: File[]) => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    return request<DocumentDetail[]>('/api/documents', {
      method: 'POST',
      body: form,
    })
  },
  patchDocument: (id: string, result_json: Record<string, unknown>) =>
    request<DocumentDetail>(`/api/documents/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ result_json }),
    }),
  deleteDocument: (id: string) =>
    request<void>(`/api/documents/${id}`, {
      method: 'DELETE',
    }),
  downloadJsonUrl: (id: string) => `/api/documents/${id}/download.json`,
  downloadXlsxUrl: (id: string) => `/api/documents/${id}/download.xlsx`,
  downloadDocumentsJson: async (ids: string[]) => {
    let response: Response
    try {
      response = await fetch('/api/documents/export.json', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      })
    } catch {
      throw new Error('Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.')
    }
    if (!response.ok) await fail(response)
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = downloadName(response.headers.get('Content-Disposition'))
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  },
}
