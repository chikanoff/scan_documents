import type { DocumentType } from '../../shared/api/types'

export interface RowIssue {
  index: number
  messages: string[]
}

export interface DataIssues {
  rows: RowIssue[]
  header: string[]
}

export interface FieldHint {
  text: string
  ok: boolean | null
}

export interface WeighingMath {
  heads: number
  previous: number
  current: number
  gain: number
  massDelta: number
  average: number | null
  hints: Record<string, FieldHint>
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const raw = typeof value === 'string' ? value.trim().replace(',', '.') : value
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function formatNumber(value: number): string {
  return Number(value.toFixed(2)).toString()
}

export function formatMoney(value: number): string {
  return value.toFixed(2)
}

function close(left: number, right: number, tolerance: number): boolean {
  return Math.abs(left - right) <= tolerance
}

function hint(stated: number | null, computed: number, tolerance: number, extra?: string): FieldHint {
  const tail = extra ? `, ${extra}` : ''
  if (stated == null) {
    return { text: `по строкам ${formatNumber(computed)}${tail}`, ok: null }
  }
  if (close(stated, computed, tolerance)) {
    return { text: `по строкам ${formatNumber(computed)}${tail}`, ok: true }
  }
  const gap = stated - computed
  return {
    text: `по строкам ${formatNumber(computed)}, расхождение ${formatNumber(gap)}${tail}`,
    ok: false,
  }
}

export function weighingMath(data: Record<string, unknown> | null): WeighingMath | null {
  if (!data) return null
  const rows = (data.rows as Array<Record<string, unknown>>) || []
  let heads = 0
  let previous = 0
  let current = 0
  let gain = 0
  for (const row of rows) {
    heads += num(row.heads) ?? 0
    const prev = num(row.weight_previous_kg)
    const curr = num(row.weight_current_kg)
    const rowGain = num(row.gain_kg)
    if (prev != null) previous += prev
    if (curr != null) current += curr
    if (rowGain != null) gain += rowGain
  }
  const massDelta = current - previous
  const average = heads > 0 ? gain / heads : null
  const totalTol = 5
  const hints: Record<string, FieldHint> = {
    total_heads: hint(num(data.total_heads), heads, 1.5),
    total_weight_previous_kg: hint(num(data.total_weight_previous_kg), previous, totalTol),
    total_weight_current_kg: hint(num(data.total_weight_current_kg), current, totalTol),
    total_gain_kg: hint(num(data.total_gain_kg), gain, totalTol),
    total_gain_reported: hint(num(data.total_gain_reported), gain, totalTol),
  }
  if (!close(gain, massDelta, totalTol)) {
    const gainHint = hints.total_gain_kg
    gainHint.text += `, по итогам масс ${formatNumber(massDelta)}`
    gainHint.ok = false
  }
  const statedAverage = num(data.average_gain_per_head)
  if (average == null) {
    hints.average_gain_per_head = { text: 'нет голов для среднего', ok: null }
  } else {
    hints.average_gain_per_head = hint(statedAverage, average, 0.05)
  }
  return { heads, previous, current, gain, massDelta, average, hints }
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
        messages.push(`Прирост ${gain}, а масса сейчас − ранее = ${expected}`)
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

export interface ReceiptMath {
  itemsSum: number
  vatSum: number | null
  hints: Record<string, FieldHint>
}

const MONEY_TOL = 0.02

function includedVat(amount: number, rate: number): number {
  if (rate === 0) return 0
  return (amount * rate) / (100 + rate)
}

function lineVat(item: Record<string, unknown>): number | null {
  const amount = num(item.amount)
  const rate = num(item.vat_rate)
  const perUnit = num(item.vat_per_unit)
  const qty = num(item.quantity) ?? 1
  const fromRate = amount != null && rate != null ? includedVat(amount, rate) : null
  if (perUnit != null) {
    const asLine = perUnit
    const asEach = perUnit * qty
    if (fromRate != null) {
      return Math.abs(asLine - fromRate) <= Math.abs(asEach - fromRate) ? asLine : asEach
    }
    if (amount != null && asEach > amount + MONEY_TOL && asLine <= amount + MONEY_TOL) return asLine
    return asEach
  }
  return fromRate
}

function moneyHint(stated: number | null, computed: number, tolerance: number, label: string): FieldHint {
  if (stated == null) return { text: `${label} ${formatMoney(computed)}`, ok: null }
  if (close(stated, computed, tolerance)) return { text: `${label} ${formatMoney(computed)}`, ok: true }
  const gap = stated - computed
  return {
    text: `${label} ${formatMoney(computed)}, расхождение ${formatMoney(gap)}`,
    ok: false,
  }
}

export function receiptMath(data: Record<string, unknown> | null): ReceiptMath | null {
  if (!data) return null
  const items = (data.items as Array<Record<string, unknown>>) || []
  let itemsSum = 0
  let amountLines = 0
  let vatSum = 0
  let vatLines = 0
  let printedVat = 0
  let printedVatLines = 0
  for (const item of items) {
    const amount = num(item.amount)
    if (amount != null) {
      itemsSum += amount
      amountLines += 1
    }
    const vat = lineVat(item)
    if (vat != null && amount != null) {
      vatSum += vat
      vatLines += 1
    }
    const perUnit = num(item.vat_per_unit)
    if (perUnit != null) {
      printedVat += perUnit
      printedVatLines += 1
    }
  }

  const totalTol = Math.max(0.05, 0.01 * amountLines)
  const vatTol = Math.max(0.05, 0.02 * Math.max(amountLines, 1))
  const hints: Record<string, FieldHint> = {
    total_amount: moneyHint(num(data.total_amount), itemsSum, totalTol, 'по позициям'),
  }

  const statedVat = num(data.total_vat)
  if (amountLines > 0 && vatLines === amountLines) {
    hints.total_vat = moneyHint(statedVat, vatSum, vatTol, 'по позициям')
  } else if (amountLines > 0) {
    const vat20 = (itemsSum * 20) / 120
    const vat10 = (itemsSum * 10) / 110
    if (statedVat == null) {
      hints.total_vat = { text: `20% от суммы позиций ${formatMoney(vat20)}`, ok: null }
    } else if (Math.abs(statedVat) <= MONEY_TOL) {
      hints.total_vat = { text: 'без НДС', ok: true }
    } else if (close(statedVat, vat20, vatTol)) {
      hints.total_vat = { text: `20% от суммы позиций ${formatMoney(vat20)}`, ok: true }
    } else if (close(statedVat, vat10, vatTol)) {
      hints.total_vat = { text: `10% от суммы позиций ${formatMoney(vat10)}`, ok: true }
    } else {
      hints.total_vat = {
        text: `20% от суммы позиций ${formatMoney(vat20)}, на чеке ${formatMoney(statedVat)}`,
        ok: false,
      }
    }
  }

  const payable = num(data.total_amount) ?? (amountLines > 0 ? itemsSum : null)
  const tendered = num(data.cash_tendered)
  const change = num(data.change)
  const bonuses = num(data.bonuses) ?? 0
  if (payable != null && tendered != null) {
    const expectedCash = payable + (change ?? 0)
    const expectedWithBonus = expectedCash - bonuses
    const cashOk = close(tendered, expectedCash, MONEY_TOL)
    const bonusPays = bonuses > 0 && !cashOk && close(tendered, expectedWithBonus, MONEY_TOL)
    const expectedTendered = bonusPays ? expectedWithBonus : expectedCash
    const parts = ['итого']
    if (change != null) parts.push('сдача')
    let label = parts.join(' + ')
    if (bonusPays) label += ' − бонусы'
    hints.cash_tendered = moneyHint(tendered, expectedTendered, MONEY_TOL, label)
    if (change != null) {
      const expectedChange = tendered + (bonusPays ? bonuses : 0) - payable
      const changeLabel = bonusPays ? 'внесено + бонусы − итого' : 'внесено − итого'
      hints.change = moneyHint(change, expectedChange, MONEY_TOL, changeLabel)
    }
    if (num(data.bonuses) != null) {
      hints.bonuses = bonusPays
        ? { text: `учтены в оплате ${formatMoney(bonuses)}`, ok: true }
        : { text: 'в оплату не входят', ok: null }
    }
  }

  const uid = String(data.uid ?? '').trim()
  if (uid) {
    hints.uid = /^[0-9A-Fa-f]{24}$/.test(uid)
      ? { text: '24 hex', ok: true }
      : { text: 'нужно 24 hex-символа', ok: false }
  }
  const unp = String(data.unp ?? '').trim()
  if (unp) {
    hints.unp = /^\d{9}$/.test(unp)
      ? { text: '9 цифр', ok: true }
      : { text: 'нужно 9 цифр', ok: false }
  }

  return { itemsSum, vatSum: printedVatLines > 0 ? printedVat : null, hints }
}

function receiptIssues(data: Record<string, unknown>): DataIssues {
  const items = (data.items as Array<Record<string, unknown>>) || []
  const math = receiptMath(data)
  const rowIssues: RowIssue[] = []

  items.forEach((item, index) => {
    const messages: string[] = []
    if (!String(item.name ?? '').trim()) messages.push('Пустое название')
    const qty = num(item.quantity)
    const price = num(item.unit_price)
    const amount = num(item.amount)
    const rate = num(item.vat_rate)
    const perUnit = num(item.vat_per_unit)
    if (qty != null && price != null && amount != null) {
      const expected = qty * price
      if (Math.abs(expected - amount) > MONEY_TOL) {
        messages.push(`${qty}×${price}=${formatMoney(expected)}, в сумме ${formatMoney(amount)}`)
      }
    } else if (qty != null && price != null && amount == null) {
      messages.push(`Нет суммы, по цене ${formatMoney(qty * price)}`)
    }
    if (amount != null && rate != null && rate !== 0 && perUnit != null) {
      const fromRate = (amount * rate) / (100 + rate)
      const asLine = Math.abs(perUnit - fromRate)
      const asEach = Math.abs(perUnit * (qty ?? 1) - fromRate)
      if (Math.min(asLine, asEach) > MONEY_TOL) {
        messages.push(`НДС ${formatMoney(perUnit)} не сходится со ставкой ${rate}% (${formatMoney(fromRate)})`)
      }
    }
    if (messages.length) rowIssues.push({ index, messages })
  })

  const header: string[] = []
  if (!items.length) header.push('Нет позиций товаров')
  const totalHint = math?.hints.total_amount
  if (totalHint?.ok === false) {
    header.push(`Итого к оплате не сходится: ${totalHint.text}`)
  }
  const vatHint = math?.hints.total_vat
  if (vatHint?.ok === false) header.push(`Итого НДС не сходится: ${vatHint.text}`)
  const payHint = math?.hints.cash_tendered
  if (payHint?.ok === false) header.push(`Оплата не сходится: ${payHint.text}`)
  if (math?.hints.uid?.ok === false) header.push('УИ должен быть 24 hex-символа')
  if (math?.hints.unp?.ok === false) header.push('УНП должен быть 9 цифр')

  return { rows: rowIssues, header }
}
