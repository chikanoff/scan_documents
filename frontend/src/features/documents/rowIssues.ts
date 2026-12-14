import type { DocumentType } from '../../shared/api/types'

export interface RowIssue {
  index: number
  messages: string[]
}

export interface DataIssues {
  rows: RowIssue[]
  header: string[]
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function findDataIssues(
  documentType: DocumentType,
  data: Record<string, unknown> | null,
): DataIssues {
  if (!data) return { rows: [], header: [] }

  if (documentType === 'weighing_sheet_306') {
    return weighingIssues(data)
  }
  if (documentType === 'cash_receipt') {
    return receiptIssues(data)
  }
  return { rows: [], header: [] }
}

function weighingIssues(data: Record<string, unknown>): DataIssues {
  const rows = (data.rows as Array<Record<string, unknown>>) || []
  const rowIssues: RowIssue[] = []
  let sumHeads = 0
  let sumPrev = 0
  let sumCurr = 0
  let sumGain = 0
  const tol = 1.5

  rows.forEach((row, index) => {
    const messages: string[] = []
    const inv = String(row.inventory_number ?? '').trim()
    if (!inv) messages.push('Пустой инвентарный номер')

    const prev = num(row.weight_previous_kg)
    const curr = num(row.weight_current_kg)
    const gain = num(row.gain_kg)
    const heads = num(row.heads) ?? 0
    sumHeads += heads
    if (prev != null) sumPrev += prev
    if (curr != null) sumCurr += curr
    if (gain != null) sumGain += gain

    if (prev != null && curr != null && gain != null) {
      const expected = curr - prev
      if (Math.abs(expected - gain) > tol) {
        messages.push(`Прирост ${gain} ≠ разница масс ${expected}`)
      }
    } else if (prev != null && curr != null && gain == null) {
      messages.push('Нет прироста')
    }
    if (prev != null && curr != null && curr < prev) {
      messages.push('Текущая масса меньше предыдущей')
    }
    if (prev == null || curr == null) {
      messages.push('Не заполнена масса')
    }

    if (messages.length) {
      rowIssues.push({ index, messages })
    }
  })

  const header: string[] = []
  const totalHeads = num(data.total_heads)
  const totalPrev = num(data.total_weight_previous_kg)
  const totalCurr = num(data.total_weight_current_kg)
  const totalGain = num(data.total_gain_kg)

  if (totalHeads != null && Math.abs(totalHeads - sumHeads) > tol) {
    header.push(`Итого голов ${totalHeads} ≠ сумма строк ${sumHeads}`)
  }
  if (totalPrev != null && Math.abs(totalPrev - sumPrev) > Math.max(tol, 5)) {
    header.push(`Итого масса ранее не сходится`)
  }
  if (totalCurr != null && Math.abs(totalCurr - sumCurr) > Math.max(tol, 5)) {
    header.push(`Итого масса сейчас не сходится`)
  }
  if (totalGain != null && Math.abs(totalGain - sumGain) > Math.max(tol, 5)) {
    header.push(`Итого прирост ${totalGain} ≠ сумма строк ${sumGain}`)
  }

  return { rows: rowIssues, header }
}

function receiptIssues(data: Record<string, unknown>): DataIssues {
  const items = (data.items as Array<Record<string, unknown>>) || []
  const rowIssues: RowIssue[] = []
  let itemsSum = 0
  const tol = 0.1

  items.forEach((item, index) => {
    const messages: string[] = []
    if (!String(item.name ?? '').trim()) messages.push('Пустое название')
    const qty = num(item.quantity)
    const price = num(item.unit_price)
    const amount = num(item.amount)
    if (amount != null) itemsSum += amount
    if (qty != null && price != null && amount != null) {
      const expected = qty * price
      if (Math.abs(expected - amount) > tol) {
        messages.push(`${qty}×${price}=${expected.toFixed(2)}, в сумме ${amount}`)
      }
    }
    if (messages.length) rowIssues.push({ index, messages })
  })

  const header: string[] = []
  const total = num(data.total_amount)
  if (total != null && items.length && Math.abs(total - itemsSum) > tol) {
    header.push(`Итого ${total} ≠ сумма позиций ${itemsSum.toFixed(2)}`)
  }
  const uid = String(data.uid ?? '').trim()
  if (uid && !/^[0-9A-Fa-f]{24}$/.test(uid)) {
    header.push('УИ должен быть 24 hex-символа')
  }
  const unp = String(data.unp ?? '').trim()
  if (unp && !/^\d{9}$/.test(unp)) {
    header.push('УНП должен быть 9 цифр')
  }

  return { rows: rowIssues, header }
}
