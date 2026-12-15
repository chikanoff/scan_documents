import { useEffect, useMemo, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Button, Input, Popconfirm, Progress, Select, Space, Table, Tag, Typography } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import gsap from 'gsap'
import type { DocumentListItem, DocumentStatus, DocumentType } from '../../shared/api/types'
import { formatDuration, pipelineLabel, statusColor, statusLabel, typeGroupLabel } from './labels'

interface Props {
  items: DocumentListItem[]
  loading?: boolean
  deletingId?: string | null
  showOwner?: boolean
  onDelete?: (id: string) => void
}

type GroupKey = 'unset' | 'weighing_sheet_306' | 'cash_receipt' | 'unknown'

const GROUP_ORDER: GroupKey[] = ['unset', 'weighing_sheet_306', 'cash_receipt', 'unknown']

const PAGE_SIZE_OPTIONS = [20, 50, 100]

function groupKey(type: DocumentType): GroupKey {
  return type ?? 'unset'
}

function bucketItems(items: DocumentListItem[]) {
  const buckets = new Map<GroupKey, DocumentListItem[]>()
  for (const item of items) {
    const key = groupKey(item.document_type)
    const bucket = buckets.get(key)
    if (bucket) bucket.push(item)
    else buckets.set(key, [item])
  }
  return buckets
}

export function DocumentsList({ items, loading, deletingId, showOwner, onDelete }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const knownIds = useRef<Set<string> | null>(null)
  const idsKey = items.map((item) => item.id).join('\n')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | DocumentStatus>('all')
  const [pageSize, setPageSize] = useState(20)
  const [pageByGroup, setPageByGroup] = useState<Record<string, number>>({})

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((item) => {
      if (status !== 'all' && item.status !== status) return false
      if (!needle) return true
      const name = item.original_filename.toLowerCase()
      const owner = (item.owner_username ?? '').toLowerCase()
      return name.includes(needle) || (showOwner && owner.includes(needle))
    })
  }, [items, query, showOwner, status])

  const groups = useMemo(() => {
    const visible = bucketItems(filtered)
    const totals = bucketItems(items)
    const narrowed = query.trim() !== '' || status !== 'all'
    return GROUP_ORDER.filter((key) => visible.has(key)).map((key) => {
      const rows = visible.get(key) ?? []
      const total = totals.get(key)?.length ?? rows.length
      return {
        key,
        label: typeGroupLabel(key === 'unset' ? null : key),
        items: rows,
        countLabel: narrowed && total !== rows.length ? `${rows.length} из ${total}` : String(rows.length),
      }
    })
  }, [filtered, items, query, status])

  useEffect(() => {
    setPageByGroup({})
  }, [query, status, pageSize])

  useEffect(() => {
    if (!ref.current || items.length === 0) return
    const ids = items.map((item) => item.id)
    const prev = knownIds.current
    knownIds.current = new Set(ids)
    const rows = [...ref.current.querySelectorAll<HTMLElement>('.ant-table-row')]
    const fresh = prev
      ? rows.filter((row) => {
          const key = row.getAttribute('data-row-key')
          return key != null && !prev.has(key)
        })
      : rows
    if (!fresh.length) return
    gsap.fromTo(
      fresh,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.04, ease: 'power2.out' },
    )
  }, [idsKey])

  const columns = useMemo(
    () => [
          {
            title: 'Файл',
            dataIndex: 'original_filename',
            width: 320,
            ellipsis: true,
            render: (name: string, row: DocumentListItem) => (
              <Link to={`/documents/${row.id}`} style={{ display: 'block', maxWidth: '100%' }}>
                <Typography.Text strong ellipsis={{ tooltip: name }} style={{ width: '100%' }}>
                  {name}
                </Typography.Text>
              </Link>
            ),
          },
          ...(showOwner
            ? [
                {
                  title: 'Владелец',
                  dataIndex: 'owner_username',
                  width: 140,
                  render: (value: string | null | undefined) => value || '—',
                },
              ]
            : []),
          {
            title: 'Статус',
            dataIndex: 'status',
            width: 140,
            render: (value: DocumentListItem['status']) => (
              <Tag color={statusColor[value]}>{statusLabel[value]}</Tag>
            ),
          },
          {
            title: 'Прогресс',
            dataIndex: 'progress',
            width: 160,
            render: (value: number, row: DocumentListItem) => {
              const active = row.status === 'pending' || row.status === 'processing'
              const percent = row.status === 'pending' ? 0 : value ?? 0
              return (
                <Progress
                  percent={percent}
                  size="small"
                  status={
                    row.status === 'error'
                      ? 'exception'
                      : active
                        ? 'active'
                        : row.status === 'needs_review'
                          ? 'normal'
                          : 'success'
                  }
                  format={(p) => `${p ?? 0}%`}
                />
              )
            },
          },
          {
            title: 'Время',
            dataIndex: 'duration_seconds',
            width: 110,
            render: (value: number | null) => formatDuration(value),
          },
          {
            title: 'Пайплайн',
            key: 'pipeline',
            width: 200,
            render: (_: unknown, row: DocumentListItem) =>
              pipelineLabel(row.ocr_engine, row.json_engine, row.engine),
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
            render: (_: unknown, row: DocumentListItem) => (
              <Space>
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
              </Space>
            ),
          },
    ],
    [deletingId, onDelete, showOwner],
  )

  const filters = items.length > 0 && (
    <Space wrap>
      <Input
        allowClear
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={showOwner ? 'Имя файла или владелец' : 'Имя файла'}
        style={{ width: 280 }}
        aria-label="Поиск документа"
      />
      <Select
        value={status}
        onChange={setStatus}
        style={{ width: 200 }}
        aria-label="Статус"
        options={[
          { value: 'all', label: 'Все статусы' },
          ...(Object.keys(statusLabel) as DocumentStatus[]).map((value) => ({
            value,
            label: statusLabel[value],
          })),
        ]}
      />
    </Space>
  )

  if (items.length === 0) {
    return (
      <div ref={ref}>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={[]}
          pagination={false}
          tableLayout="fixed"
          scroll={{ x: 1280 }}
          columns={columns}
        />
      </div>
    )
  }

  return (
    <div ref={ref}>
      <Space direction="vertical" size={20} style={{ width: '100%' }}>
        {filters}
        {groups.length === 0 ? (
          <Typography.Text type="secondary">Ничего не найдено</Typography.Text>
        ) : (
          groups.map((group) => (
            <div key={group.key}>
              <Typography.Title level={4} style={{ margin: '0 0 8px' }}>
                {group.label}{' '}
                <Typography.Text type="secondary" style={{ fontSize: 16, fontWeight: 500 }}>
                  {group.countLabel}
                </Typography.Text>
              </Typography.Title>
              <Table
                rowKey="id"
                loading={loading}
                dataSource={group.items}
                pagination={
                  group.items.length > 20
                    ? {
                        current: pageByGroup[group.key] ?? 1,
                        pageSize,
                        showSizeChanger: true,
                        pageSizeOptions: PAGE_SIZE_OPTIONS,
                        onChange: (page, size) => {
                          if (size !== pageSize) {
                            setPageSize(size)
                            return
                          }
                          setPageByGroup((prev) => ({ ...prev, [group.key]: page }))
                        },
                      }
                    : false
                }
                tableLayout="fixed"
                scroll={{ x: 1280 }}
                columns={columns}
              />
            </div>
          ))
        )}
      </Space>
    </div>
  )
}
