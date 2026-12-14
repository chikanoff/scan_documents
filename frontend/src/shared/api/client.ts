import type { DocumentDetail, DocumentListItem, HealthOut } from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  if (!response.ok) {
    let detail = response.statusText
    try {
      const data = await response.json()
      detail = data.detail ?? JSON.stringify(data)
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === 'string' ? detail : 'Ошибка запроса')
  }
  if (response.status === 204) {
    return undefined as T
  }
  return response.json() as Promise<T>
}

export const api = {
  health: () => request<HealthOut>('/api/health'),
  listDocuments: () => request<DocumentListItem[]>('/api/documents'),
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
}
