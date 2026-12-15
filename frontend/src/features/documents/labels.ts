import type { DocumentStatus, DocumentType, OcrEngine } from '../../shared/api/types'

export const statusLabel: Record<DocumentStatus, string> = {
  pending: 'В очереди',
  processing: 'Обработка',
  ready: 'Готово',
  needs_review: 'Нужна проверка',
  error: 'Ошибка',
}

export const statusColor: Record<DocumentStatus, string> = {
  pending: 'default',
  processing: 'processing',
  ready: 'success',
  needs_review: 'warning',
  error: 'error',
}

export function typeLabel(type: DocumentType): string {
  switch (type) {
    case 'weighing_sheet_306':
      return 'Ведомость 306-АПК'
    case 'cash_receipt':
      return 'Кассовый чек'
    case 'unknown':
      return 'Не распознан'
    default:
      return '—'
  }
}

/** Заголовок секции списка. null — тип ещё не определён распознаванием. */
export function typeGroupLabel(type: DocumentType): string {
  switch (type) {
    case 'weighing_sheet_306':
      return 'Ведомости 306-АПК'
    case 'cash_receipt':
      return 'Кассовые чеки'
    case 'unknown':
      return 'Не распознан'
    default:
      return 'Тип ещё не определён'
  }
}

export function engineName(engine: OcrEngine): string {
  switch (engine) {
    case 'chandra':
      return 'Chandra'
    case 'openrouter':
      return 'Qwen / OpenRouter'
    default:
      return '—'
  }
}

/** OCR и JSON — разные этапы, показываем оба. */
export function pipelineLabel(ocr: OcrEngine, json: OcrEngine, legacy?: OcrEngine): string {
  if (ocr && json) {
    if (ocr === json) {
      return `${engineName(ocr)} (OCR + JSON)`
    }
    return `${engineName(ocr)} → ${engineName(json)}`
  }
  if (ocr && !json) {
    return `${engineName(ocr)} (только OCR / HTML)`
  }
  if (!ocr && json) {
    return `${engineName(json)} (картинка → JSON)`
  }
  return engineName(legacy ?? null)
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || Number.isNaN(seconds)) {
    return '—'
  }
  const total = Math.max(0, Math.round(seconds))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  if (mins <= 0) {
    return `${secs} с`
  }
  return `${mins} мин ${secs.toString().padStart(2, '0')} с`
}
