import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Empty,
  Input,
  Space,
  Table,
  Tooltip,
  Typography,
} from 'antd'
import { SaveOutlined, WarningOutlined } from '@ant-design/icons'
import type { DocumentType } from '../../shared/api/types'
import { findDataIssues, formatMoney, formatNumber, receiptMath, weighingMath, type FieldHint } from './rowIssues'

interface Props {
  documentType: DocumentType
  data: Record<string, unknown> | null
  saving?: boolean
  onSave?: (data: Record<string, unknown>) => Promise<void> | void
}

type RowRecord = Record<string, unknown> & { key: string }

const NUMERIC_HEADER_KEYS = new Set([
  'total_heads',
  'total_gain_kg',
  'total_gain_reported',
  'average_gain_per_head',
  'total_amount',
  'total_vat',
  'total_weight_previous_kg',
  'total_weight_current_kg',
  'cash_tendered',
  'change',
  'bonuses',
])

const NUMERIC_ROW_KEYS = new Set([
  'heads',
  'weight_previous_kg',
  'weight_current_kg',
  'gain_kg',
  'quantity',
  'unit_price',
  'amount',
  'vat_per_unit',
  'vat_rate',
])

function cloneData(data: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(data)) as Record<string, unknown>
}

/** Точка и запятая — десятичный разделитель. Незаконченный ввод («31.») не схлопывается в число. */
function commitNumeric(value: string): unknown {
  const normalized = value.trim().replace(',', '.')
  if (normalized === '') return null
  if (!/^-?\d*\.?\d*$/.test(normalized)) return normalized
  const incomplete =
    normalized === '-' ||
    normalized === '.' ||
    normalized === '-.' ||
    normalized.endsWith('.') ||
    /\.\d*0$/.test(normalized)
  if (incomplete) return normalized
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : normalized
}

function finalizeNumeric(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const normalized = value.trim().replace(',', '.')
  if (normalized === '' || normalized === '-' || normalized === '.' || normalized === '-.') return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : value
}

function finalizeDraft(data: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...data }
  for (const key of NUMERIC_HEADER_KEYS) {
    if (key in next) next[key] = finalizeNumeric(next[key])
  }
  for (const collection of ['rows', 'items'] as const) {
    const list = next[collection]
    if (!Array.isArray(list)) continue
    next[collection] = list.map((row) => {
      const copy = { ...(row as Record<string, unknown>) }
      for (const key of NUMERIC_ROW_KEYS) {
        if (key in copy) copy[key] = finalizeNumeric(copy[key])
      }
      return copy
    })
  }
  return next
}

function EditableCell({
  value,
  onChange,
  warn,
  multiline,
}: {
  value: unknown
  onChange: (value: string) => void
  warn?: boolean
  multiline?: boolean
}) {
  const text = value == null ? '' : String(value)
  if (multiline) {
    return (
      <Input.TextArea
        className="result-name-input"
        autoSize={{ minRows: 1, maxRows: 4 }}
        value={text}
        title={text}
        status={warn ? 'error' : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }
  return (
    <Input
      size="small"
      value={text}
      title={text}
      status={warn ? 'error' : undefined}
      onChange={(event) => onChange(event.target.value)}
      style={{ width: '100%', minWidth: 0 }}
    />
  )
}

export function ResultTable({ documentType, data, saving, onSave }: Props) {
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null)
  const [dirty, setDirty] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  useEffect(() => {
    setDraft(data ? cloneData(data) : null)
    setDirty(false)
    setPage(1)
  }, [data])

  const issues = useMemo(() => findDataIssues(documentType, draft), [documentType, draft])
  const math = useMemo(
    () => (documentType === 'weighing_sheet_306' ? weighingMath(draft) : null),
    [documentType, draft],
  )
  const receipt = useMemo(
    () => (documentType === 'cash_receipt' ? receiptMath(draft) : null),
    [documentType, draft],
  )

  const issueByIndex = useMemo(() => {
    const map = new Map<number, string[]>()
    for (const item of issues.rows) {
      map.set(item.index, item.messages)
    }
    return map
  }, [issues.rows])

  if (!draft) {
    return <Empty description="Структурированных данных пока нет" />
  }

  const setHeader = (key: string, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const next = NUMERIC_HEADER_KEYS.has(key) ? commitNumeric(value) : value
      return { ...prev, [key]: next }
    })
    setDirty(true)
  }

  const setRowField = (collection: 'rows' | 'items', index: number, key: string, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const list = [...((prev[collection] as Array<Record<string, unknown>>) || [])]
      const row = { ...(list[index] || {}) }
      row[key] = NUMERIC_ROW_KEYS.has(key) ? commitNumeric(value) : value
      list[index] = row
      return { ...prev, [collection]: list }
    })
    setDirty(true)
  }

  const save = async () => {
    if (!draft || !onSave) return
    await onSave(finalizeDraft(draft))
    setDirty(false)
  }

  const pagination = {
    current: page,
    pageSize,
    showSizeChanger: true,
    pageSizeOptions: [10, 20, 50, 100],
    showTotal: (total: number) => `Всего ${total}`,
    onChange: (nextPage: number, nextSize: number) => {
      setPage(nextPage)
      setPageSize(nextSize)
    },
    onShowSizeChange: (_current: number, nextSize: number) => {
      setPage(1)
      setPageSize(nextSize)
    },
  }

  const headerFields =
    documentType === 'weighing_sheet_306'
      ? [
          ['organization', 'Организация'],
          ['department', 'Подразделение'],
          ['statement_number', 'Номер ведомости'],
          ['statement_date', 'Дата'],
          ['animal_group', 'Вид / группа'],
          ['assigned_to', 'Закреплены'],
          ['previous_weighing_date', 'Дата предыдущего взвешивания'],
          ['total_heads', 'Итого голов'],
          ['total_weight_previous_kg', 'Итого масса ранее, кг'],
          ['total_weight_current_kg', 'Итого масса сейчас, кг'],
          ['total_gain_kg', 'Итого прирост, кг'],
          ['total_gain_reported', 'Всего прироста (отчёт)'],
          ['average_gain_per_head', 'Средний прирост на голову'],
          ['zootechnician', 'Зоотехник'],
          ['farm_manager', 'Зав. фермой'],
          ['responsible_person', 'МОЛ'],
          ['accountant', 'Бухгалтер'],
        ]
      : documentType === 'cash_receipt'
        ? [
            ['organization', 'Организация'],
            ['address', 'Адрес'],
            ['unp', 'УНП'],
            ['rn_skko', 'РН СККО'],
            ['payment_document_number', 'Платежный документ'],
            ['total_amount', 'Итого к оплате'],
            ['total_vat', 'Итого НДС'],
            ['payment_method', 'Оплата'],
            ['cash_tendered', 'Внесено'],
            ['change', 'Сдача'],
            ['cashier', 'Кассир'],
            ['datetime', 'Дата / время'],
            ['uid', 'УИ'],
            ['cash_document_number', 'Кассовый документ'],
            ['card_mask', 'Карта'],
            ['rrn', 'RRN'],
            ['bonuses', 'Бонусы'],
            ['currency', 'Валюта'],
          ]
        : []

  const headerBlock = (
    <div className="result-header-grid">
      {headerFields.map(([key, label]) => {
        const fieldHint: FieldHint | undefined = math?.hints[key] ?? receipt?.hints[key]
        return (
          <label key={key} className="result-field">
            <span className="result-field__label">{label}</span>
            <span className="result-field__control">
              <Input
                size="small"
                status={fieldHint?.ok === false ? 'error' : undefined}
                value={draft[key] == null ? '' : String(draft[key])}
                onChange={(event) => setHeader(key, event.target.value)}
              />
            </span>
            <span
              className="result-field__hint"
              style={{
                color:
                  fieldHint?.ok === false
                    ? 'var(--error)'
                    : fieldHint?.ok
                      ? 'var(--success)'
                      : 'var(--ink-muted)',
              }}
            >
              {fieldHint?.text ?? ''}
            </span>
          </label>
        )
      })}
    </div>
  )

  const alerts = (
    <>
      {issues.header.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="Итоги не сходятся"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {issues.header.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          }
        />
      )}
      {issues.rows.length > 0 ? (
        <Alert
          type="error"
          showIcon
          message={`Строк, где расчёт не сходится: ${issues.rows.length}`}
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {issues.rows
                .flatMap((row) => row.messages)
                .slice(0, 8)
                .map((item) => (
                  <li key={item}>{item}</li>
                ))}
              {issues.rows.flatMap((row) => row.messages).length > 8 && (
                <li>Остальные отмечены в таблице.</li>
              )}
            </ul>
          }
        />
      ) : issues.header.length > 0 ? null : (
        <Typography.Text type="secondary">
          {documentType === 'cash_receipt'
            ? 'Суммы позиций, итог, НДС и оплата между собой сходятся. Это не сверка с чеком: если цифра прочитана неверно и остальные поля с ней согласованы, проверка этого не увидит.'
            : 'Суммы распознанных чисел между собой сходятся. Это не сверка с бланком: если цифра прочитана неверно, но прирост и итог с ней согласованы, проверка этого не увидит.'}
        </Typography.Text>
      )}
    </>
  )

  const saveBar = (
    <Space>
      <Button type="primary" icon={<SaveOutlined />} disabled={!dirty} loading={saving} onClick={save}>
        Сохранить таблицу
      </Button>
      {dirty && <Typography.Text type="secondary">Есть несохранённые правки</Typography.Text>}
    </Space>
  )

  if (documentType === 'weighing_sheet_306') {
    const rows = ((draft.rows as Array<Record<string, unknown>>) || []).map((row, index) => ({
      ...row,
      key: String(index),
      __index: index,
    })) as Array<RowRecord & { __index: number }>

    return (
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {alerts}
        {headerBlock}
        <Table
          size="small"
          pagination={pagination}
          dataSource={rows}
          rowKey="key"
          scroll={{ x: 560 }}
          rowClassName={(record) =>
            issueByIndex.has(record.__index) ? 'result-row-warn' : ''
          }
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} />
              <Table.Summary.Cell index={1}>Сумма строк</Table.Summary.Cell>
              <Table.Summary.Cell index={2}>{formatNumber(math?.heads ?? 0)}</Table.Summary.Cell>
              <Table.Summary.Cell index={3}>{formatNumber(math?.previous ?? 0)}</Table.Summary.Cell>
              <Table.Summary.Cell index={4}>{formatNumber(math?.current ?? 0)}</Table.Summary.Cell>
              <Table.Summary.Cell index={5}>{formatNumber(math?.gain ?? 0)}</Table.Summary.Cell>
            </Table.Summary.Row>
          )}
          columns={[
            {
              title: '',
              key: 'warn',
              width: 40,
              render: (_value, record) => {
                const messages = issueByIndex.get(record.__index)
                if (!messages?.length) return null
                return (
                  <Tooltip title={messages.join('; ')}>
                    <WarningOutlined style={{ color: '#e0a045' }} />
                  </Tooltip>
                )
              },
            },
            {
              title: 'Инв. номер',
              dataIndex: 'inventory_number',
              render: (value, record) => {
                const warn = issueByIndex.has(record.__index)
                return (
                  <EditableCell
                    value={value}
                    warn={warn}
                    onChange={(next) => setRowField('rows', record.__index, 'inventory_number', next)}
                  />
                )
              },
            },
            {
              title: 'Голов',
              dataIndex: 'heads',
              width: 88,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  onChange={(next) => setRowField('rows', record.__index, 'heads', next)}
                />
              ),
            },
            {
              title: 'Масса ранее',
              dataIndex: 'weight_previous_kg',
              width: 110,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('rows', record.__index, 'weight_previous_kg', next)}
                />
              ),
            },
            {
              title: 'Масса сейчас',
              dataIndex: 'weight_current_kg',
              width: 110,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('rows', record.__index, 'weight_current_kg', next)}
                />
              ),
            },
            {
              title: 'Прирост',
              dataIndex: 'gain_kg',
              width: 100,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('rows', record.__index, 'gain_kg', next)}
                />
              ),
            },
          ]}
        />
        {saveBar}
      </Space>
    )
  }

  if (documentType === 'cash_receipt') {
    const items = ((draft.items as Array<Record<string, unknown>>) || []).map((row, index) => ({
      ...row,
      key: String(index),
      __index: index,
    })) as Array<RowRecord & { __index: number }>

    return (
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {alerts}
        {headerBlock}
        <Table
          className="result-items"
          size="small"
          pagination={items.length > 10 ? pagination : false}
          dataSource={items}
          rowKey="key"
          tableLayout="fixed"
          rowClassName={(record) =>
            issueByIndex.has(record.__index) ? 'result-row-warn' : ''
          }
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} />
              <Table.Summary.Cell index={1}>Сумма позиций</Table.Summary.Cell>
              <Table.Summary.Cell index={2} />
              <Table.Summary.Cell index={3} />
              <Table.Summary.Cell index={4} />
              <Table.Summary.Cell index={5}>{formatMoney(receipt?.itemsSum ?? 0)}</Table.Summary.Cell>
              <Table.Summary.Cell index={6}>
                {receipt?.vatSum == null ? '' : formatMoney(receipt.vatSum)}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={7} />
            </Table.Summary.Row>
          )}
          columns={[
            {
              title: '',
              key: 'warn',
              width: 40,
              render: (_value, record) => {
                const messages = issueByIndex.get(record.__index)
                if (!messages?.length) return null
                return (
                  <Tooltip title={messages.join('; ')}>
                    <WarningOutlined style={{ color: '#e0a045' }} />
                  </Tooltip>
                )
              },
            },
            {
              title: 'Товар',
              dataIndex: 'name',
              className: 'result-items__name',
              render: (value, record) => (
                <EditableCell
                  multiline
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'name', next)}
                />
              ),
            },
            {
              title: 'Кол-во',
              dataIndex: 'quantity',
              width: 72,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'quantity', next)}
                />
              ),
            },
            {
              title: 'Ед.',
              dataIndex: 'unit',
              width: 52,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  onChange={(next) => setRowField('items', record.__index, 'unit', next)}
                />
              ),
            },
            {
              title: 'Цена',
              dataIndex: 'unit_price',
              width: 72,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'unit_price', next)}
                />
              ),
            },
            {
              title: 'Сумма',
              dataIndex: 'amount',
              width: 80,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'amount', next)}
                />
              ),
            },
            {
              title: 'НДС за ед.',
              dataIndex: 'vat_per_unit',
              width: 88,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'vat_per_unit', next)}
                />
              ),
            },
            {
              title: 'НДС, %',
              dataIndex: 'vat_rate',
              width: 64,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'vat_rate', next)}
                />
              ),
            },
          ]}
        />
        {saveBar}
      </Space>
    )
  }

  return (
    <Typography.Paragraph>
      Неизвестный тип документа. Откройте вкладку JSON.
    </Typography.Paragraph>
  )
}
