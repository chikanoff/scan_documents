export type DocumentStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'needs_review'
  | 'error'

export type DocumentType = 'weighing_sheet_306' | 'cash_receipt' | 'unknown' | null
export type OcrEngine = 'chandra' | 'openrouter' | null

export interface ProcessingLogEntry {
  ts: string
  level: string
  step?: string | null
  message: string
  progress?: number | null
}

export interface DocumentPage {
  id: string
  page_number: number
  image_url: string
  has_html: boolean
}

export interface DocumentListItem {
  id: string
  original_filename: string
  status: DocumentStatus
  document_type: DocumentType
  engine: OcrEngine
  ocr_engine: OcrEngine
  json_engine: OcrEngine
  progress: number
  processing_started_at: string | null
  processing_finished_at: string | null
  duration_seconds: number | null
  created_at: string
  updated_at: string
  owner_username?: string | null
}

export interface DocumentProgress {
  id: string
  status: DocumentStatus
  progress: number
  duration_seconds: number | null
  document_type: DocumentType
  engine: OcrEngine
  ocr_engine: OcrEngine
  json_engine: OcrEngine
}

export type UserRole = 'admin' | 'user'

export interface AuthUser {
  id: string
  username: string
  role: UserRole
  is_active: boolean
  created_at: string
}

export interface DocumentDetail extends DocumentListItem {
  content_type: string
  result_json: Record<string, unknown> | null
  validation_errors: string[] | null
  error_message: string | null
  processing_log: ProcessingLogEntry[] | null
  pages: DocumentPage[]
}

export interface HealthOut {
  status: string
  chandra: string
  database: string
}
