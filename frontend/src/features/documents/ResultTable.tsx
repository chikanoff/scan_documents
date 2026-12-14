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
import { findDataIssues } from './rowIssues'

interface Props {
  documentType: DocumentType
  data: Record<string, unknown> | null
  saving?: boolean
  onSave?: (data: Record<string, unknown>) => Promise<void> | void
}

type RowRecord = Record<string, unknown> & { key: string }

function cloneData(data: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(data)) as Record<string, unknown>
}

function EditableCell({
  value,
  onChange,
  warn,
}: {
  value: unknown
  onChange: (value: string) => void
  warn?: boolean
}) {
  return (
    <Input
      size="small"
      value={value == null ? '' : String(value)}
      status={warn ? 'error' : undefined}
      onChange={(event) => onChange(event.target.value)}
      style={{ minWidth: 64 }}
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

  const numericHeaderKeys = new Set([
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

  const setHeader = (key: string, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      let next: unknown = value
      if (numericHeaderKeys.has(key)) {
        if (value.trim() === '') next = null
        else if (!Number.isNaN(Number(value))) next = Number(value)
      }
      return { ...prev, [key]: next }
    })
    setDirty(true)
  }

  const setRowField = (collection: 'rows' | 'items', index: number, key: string, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const list = [...((prev[collection] as Array<Record<string, unknown>>) || [])]
      const row = { ...(list[index] || {}) }
      const numericKeys = new Set([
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
      if (numericKeys.has(key) && value.trim() !== '' && !Number.isNaN(Number(value))) {
        row[key] = Number(value)
      } else if (numericKeys.has(key) && value.trim() === '') {
        row[key] = null
      } else {
        row[key] = value
      }
      list[index] = row
      return { ...prev, [collection]: list }
    })
    setDirty(true)
  }

  const save = async () => {
    if (!draft || !onSave) return
    await onSave(draft)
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
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: 8,
      }}
    >
      {headerFields.map(([key, label]) => (
        <label key={key} style={{ display: 'grid', gap: 4 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {label}
          </Typography.Text>
          <Input
            size="small"
            value={draft[key] == null ? '' : String(draft[key])}
            onChange={(event) => setHeader(key, event.target.value)}
          />
        </label>
      ))}
    </div>
  )

  const alerts = (
    <>
      {issues.header.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="Возможные ошибки в шапке / итогах"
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
          message={`Строк с возможными ошибками: ${issues.rows.length}`}
          description="Ошибочные строки подсвечены в таблице. Наведите на иконку предупреждения — увидите причину."
        />
      ) : (
        <Typography.Text type="secondary">
          Автопроверка строк: явных арифметических ошибок не найдено. Можно править поля вручную.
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
          rowClassName={(record) =>
            issueByIndex.has(record.__index) ? 'result-row-warn' : ''
          }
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
          size="small"
          pagination={items.length > 10 ? pagination : false}
          dataSource={items}
          rowKey="key"
          rowClassName={(record) =>
            issueByIndex.has(record.__index) ? 'result-row-warn' : ''
          }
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
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'name', next)}
                />
              ),
            },
            {
              title: 'Кол-во',
              dataIndex: 'quantity',
              width: 90,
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
              width: 70,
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
              width: 90,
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
              width: 90,
              render: (value, record) => (
                <EditableCell
                  value={value}
                  warn={issueByIndex.has(record.__index)}
                  onChange={(next) => setRowField('items', record.__index, 'amount', next)}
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
