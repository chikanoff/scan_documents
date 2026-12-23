import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, Empty, Input, Popconfirm, Table, message } from 'antd'
import type { TableColumnsType } from 'antd'
import {
  DeleteOutlined,
  DownloadOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  ShoppingOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import type { DocumentListItem, DocumentStatus, DocumentType } from '../../shared/api/types'
import { Pill, type Tone } from '../../shared/ui/Pill'
import { ProgressBar } from '../../shared/ui/ProgressBar'
import { formatDuration, pipelineLabel, statusLabel, typeLabel } from './labels'

export type StatusFilter = 'all' | 'active' | DocumentStatus

type TypeFilter = 'all' | 'weighing_sheet_306' | 'cash_receipt' | 'unknown' | 'unset'

interface Props {
  items: DocumentListItem[]
  loading?: boolean
  deletingId?: string | null
  bulkDeleting?: boolean
  exporting?: boolean
  showOwner?: boolean
  status: StatusFilter
  onDelete?: (id: string) => void
  onBulkDelete?: (ids: string[]) => Promise<void>
  onDownloadJson?: (ids: string[]) => Promise<void>
}

const TYPE_OPTIONS: Array<{ key: TypeFilter; label: string }> = [
  { key: 'all', label: 'Все' },
  { key: 'weighing_sheet_306', label: 'Ведомости 306-АПК' },
  { key: 'cash_receipt', label: 'Кассовые чеки' },
  { key: 'unknown', label: 'Не распознан' },
  { key: 'unset', label: 'Без типа' },
]

const STATUS_TONE: Record<DocumentStatus, Tone> = {
  pending: 'neutral',
  processing: 'active',
  ready: 'success',
  needs_review: 'warning',
  error: 'error',
}

function groupKey(type: DocumentType): Exclude<TypeFilter, 'all'> {
  return type ?? 'unset'
}

function typeVisual(type: DocumentType): { icon: ReactNode; tone: Tone } {
  switch (type) {
    case 'weighing_sheet_306':
      return { icon: <FileTextOutlined />, tone: 'active' }
    case 'cash_receipt':
      return { icon: <ShoppingOutlined />, tone: 'warning' }
    default:
      return { icon: <FileSearchOutlined />, tone: 'neutral' }
  }
}

function canExport(item: DocumentListItem): boolean {
  return item.status === 'ready'
}

export function DocumentsList({
  items,
  loading,
  deletingId,
  bulkDeleting,
  exporting,
  showOwner,
  status,
  onDelete,
  onBulkDelete,
  onDownloadJson,
}: Props) {
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [selected, setSelected] = useState<string[]>([])

  const typeCounts = useMemo(() => {
    const counts: Record<TypeFilter, number> = {
      all: items.length,
      weighing_sheet_306: 0,
      cash_receipt: 0,
      unknown: 0,
      unset: 0,
    }
    for (const item of items) counts[groupKey(item.document_type)] += 1
    return counts
  }, [items])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((item) => {
      if (status === 'active') {
        if (item.status !== 'pending' && item.status !== 'processing') return false
      } else if (status !== 'all' && item.status !== status) {
        return false
      }
      if (typeFilter !== 'all' && groupKey(item.document_type) !== typeFilter) return false
      if (!needle) return true
      const name = item.original_filename.toLowerCase()
      const owner = (item.owner_username ?? '').toLowerCase()
      return name.includes(needle) || (showOwner && owner.includes(needle))
    })
  }, [items, query, showOwner, status, typeFilter])

  useEffect(() => {
    setPage(1)
  }, [query, status, typeFilter, pageSize])

  const readyIds = useMemo(
    () => new Set(items.filter(canExport).map((item) => item.id)),
    [items],
  )
  const readySelected = selected.filter((id) => readyIds.has(id))

  const download = async () => {
    if (!onDownloadJson || readySelected.length === 0) return
    try {
      await onDownloadJson(readySelected)
      const count = readySelected.length
      setSelected((prev) => prev.filter((id) => !readyIds.has(id)))
      message.success(count === 1 ? 'JSON скачан' : `Скачан архив: ${count} документов`)
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось скачать JSON')
    }
  }

  const columns = useMemo<TableColumnsType<DocumentListItem>>(() => {
    const base: TableColumnsType<DocumentListItem> = [
      {
        title: 'Документ',
        dataIndex: 'original_filename',
        render: (name: string, row) => {
          const visual = typeVisual(row.document_type)
          return (
            <Link to={`/documents/${row.id}`} className="doc-cell">
              <span className={`doc-cell__icon tone-${visual.tone}`}>{visual.icon}</span>
              <span className="doc-cell__body">
                <span className="doc-cell__name">{name}</span>
                <span className="doc-cell__meta">
                  {typeLabel(row.document_type)} ·{' '}
                  {pipelineLabel(row.ocr_engine, row.json_engine, row.engine)}
                </span>
              </span>
            </Link>
          )
        },
      },
    ]

    if (showOwner) {
      base.push({
        title: 'Владелец',
        dataIndex: 'owner_username',
        width: 150,
        render: (value: string | null | undefined) => value || '—',
      })
    }

    base.push(
      {
        title: 'Статус',
        dataIndex: 'status',
        width: 160,
        render: (value: DocumentStatus) => (
          <Pill tone={STATUS_TONE[value]}>{statusLabel[value]}</Pill>
        ),
      },
      {
        title: 'Прогресс',
        dataIndex: 'progress',
        width: 190,
        render: (value: number, row) => (
          <ProgressBar
            percent={
              row.status === 'pending'
                ? 0
                : value ?? (row.status === 'ready' || row.status === 'needs_review' ? 100 : 0)
            }
            tone={STATUS_TONE[row.status]}
            active={row.status === 'processing'}
          />
        ),
      },
      {
        title: 'Время',
        dataIndex: 'duration_seconds',
        width: 110,
        render: (value: number | null) => formatDuration(value),
      },
      {
        title: 'Создан',
        dataIndex: 'created_at',
        width: 140,
        render: (value: string) => dayjs(value).format('DD.MM.YYYY HH:mm'),
      },
      {
        title: '',
        key: 'actions',
        width: 64,
        render: (_: unknown, row) => (
          <Popconfirm
            title="Удалить документ?"
            description="Будут удалены запись и файлы на диске."
            okText="Удалить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete?.(row.id)}
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              loading={deletingId === row.id}
              aria-label="Удалить"
            />
          </Popconfirm>
        ),
      },
    )

    return base
  }, [deletingId, onDelete, showOwner])

  if (!loading && items.length === 0) {
    return (
      <div className="panel panel--table fade-up">
        <div className="panel__body">
          <Empty description="Пока нет документов. Загрузите первый скан выше." />
        </div>
      </div>
    )
  }

  return (
    <div className="fade-up">
      <div className="toolbar">
        <Input
          allowClear
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={showOwner ? 'Имя файла или владелец' : 'Имя файла'}
          className="toolbar__search"
          aria-label="Поиск документа"
        />
        <Button
          icon={<DownloadOutlined />}
          disabled={readySelected.length === 0}
          loading={exporting}
          onClick={() => void download()}
        >
          Скачать JSON{readySelected.length > 0 ? ` (${readySelected.length})` : ''}
        </Button>
        <Popconfirm
          title={`Удалить ${selected.length} документ(ов)?`}
          description="Будут удалены записи и файлы на диске. Действие необратимо."
          okText="Удалить"
          cancelText="Отмена"
          okButtonProps={{ danger: true }}
          onConfirm={async () => {
            await onBulkDelete?.(selected)
            setSelected([])
          }}
        >
          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={selected.length === 0}
            loading={bulkDeleting}
          >
            Удалить{selected.length > 0 ? ` (${selected.length})` : ''}
          </Button>
        </Popconfirm>
        <span className="toolbar__hint">JSON — только для «Готово»</span>
        <div className="toolbar__spacer" />
        <div className="filter-chips" role="group" aria-label="Тип документа">
          {TYPE_OPTIONS.filter((option) => option.key === 'all' || typeCounts[option.key] > 0).map(
            (option) => (
              <button
                key={option.key}
                type="button"
                className={`chip${typeFilter === option.key ? ' is-active' : ''}`}
                onClick={() => setTypeFilter(option.key)}
                aria-pressed={typeFilter === option.key}
              >
                {option.label}
                <span className="chip__count">{typeCounts[option.key]}</span>
              </button>
            ),
          )}
        </div>
      </div>

      <div className="panel panel--table">
        <Table<DocumentListItem>
          className="doc-table"
          rowKey="id"
          loading={loading}
          dataSource={filtered}
          columns={columns}
          tableLayout="fixed"
          scroll={{ x: 1120 }}
          rowSelection={{
            selectedRowKeys: selected,
            preserveSelectedRowKeys: true,
            onChange: (keys) => setSelected(keys.map(String)),
            getCheckboxProps: (row) => ({
              title: canExport(row)
                ? 'Можно скачать JSON или удалить'
                : 'Можно выбрать для удаления',
            }),
            selections: [
              Table.SELECTION_ALL,
              Table.SELECTION_INVERT,
              {
                key: 'ready',
                text: 'Все готовые',
                onSelect: () => {
                  setSelected(filtered.filter(canExport).map((item) => item.id))
                },
              },
            ],
          }}
          locale={{ emptyText: <Empty description="Ничего не найдено" /> }}
          pagination={{
            current: page,
            pageSize,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            showTotal: (total) => `Всего ${total}`,
            onChange: (nextPage, nextSize) => {
              if (nextSize !== pageSize) {
                setPageSize(nextSize)
                setPage(1)
                return
              }
              setPage(nextPage)
            },
          }}
        />
      </div>
    </div>
  )
}
