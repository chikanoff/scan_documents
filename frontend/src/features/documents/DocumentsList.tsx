import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Button, Popconfirm, Progress, Space, Table, Tag, Typography } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import gsap from 'gsap'
import type { DocumentListItem } from '../../shared/api/types'
import { formatDuration, pipelineLabel, statusColor, statusLabel, typeLabel } from './labels'

interface Props {
  items: DocumentListItem[]
  loading?: boolean
  deletingId?: string | null
  showOwner?: boolean
  onDelete?: (id: string) => void
}

export function DocumentsList({ items, loading, deletingId, showOwner, onDelete }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || items.length === 0) return
    const rows = ref.current.querySelectorAll('.ant-table-row')
    if (!rows.length) return
    gsap.fromTo(
      rows,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.04, ease: 'power2.out' },
    )
  }, [items])

  return (
    <div ref={ref}>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={items}
        pagination={{ pageSize: 12 }}
        tableLayout="fixed"
        scroll={{ x: 1440 }}
        columns={[
          {
            title: 'Файл',
            dataIndex: 'original_filename',
            width: 320,
            ellipsis: true,
            render: (name: string, row) => (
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
            title: 'Тип',
            dataIndex: 'document_type',
            width: 160,
            render: (value: DocumentListItem['document_type']) => typeLabel(value),
          },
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
            render: (value: number, row) => {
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
        ]}
      />
    </div>
  )
}
