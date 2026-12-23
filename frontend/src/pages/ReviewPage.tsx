import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Empty, Image, Table, Typography, message } from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  RightOutlined,
  StepForwardOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { api } from '../shared/api/client'
import type { DocumentDetail, DocumentListItem } from '../shared/api/types'
import { ResultTable, type ResultTableHandle } from '../features/documents/ResultTable'
import type { DataIssues } from '../features/documents/rowIssues'
import { Pill } from '../shared/ui/Pill'
import { ProgressBar } from '../shared/ui/ProgressBar'
import { statusLabel, typeLabel } from '../features/documents/labels'

export function ReviewPage() {
  const navigate = useNavigate()
  const [queue, setQueue] = useState<DocumentListItem[]>([])
  const [total, setTotal] = useState(0)
  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [issues, setIssues] = useState<DataIssues | null>(null)
  const [issuePage, setIssuePage] = useState(1)
  const tableRef = useRef<ResultTableHandle>(null)

  const loadQueue = useCallback(async () => {
    const docs = await api.listDocuments()
    const review = docs.filter((item) => item.status === 'needs_review')
    setQueue(review)
    return review
  }, [])

  const loadDoc = useCallback(async (id: string) => {
    const data = await api.getDocument(id)
    setDoc(data)
    setDirty(false)
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        setLoading(true)
        const review = await loadQueue()
        if (!alive) return
        setTotal(review.length)
        if (review.length > 0) {
          await loadDoc(review[0].id)
        }
      } catch (error) {
        message.error(error instanceof Error ? error.message : 'Не удалось загрузить очередь')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [loadQueue, loadDoc])

  useEffect(() => {
    setIssuePage(1)
  }, [doc?.id])

  const handleSave = async (payload: Record<string, unknown>) => {
    if (!doc) return
    setSaving(true)
    try {
      const updated = await api.patchDocument(doc.id, payload)
      setDoc(updated)
      message.success('Изменения сохранены')
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось сохранить')
      throw error
    } finally {
      setSaving(false)
    }
  }

  const handleSaveAndNext = async (payload: Record<string, unknown>) => {
    if (!doc) return
    setSaving(true)
    try {
      const updated = await api.patchDocument(doc.id, payload)
      const review = await loadQueue()
      const next = review.find((item) => item.id !== doc.id)
      if (next) {
        await loadDoc(next.id)
      } else if (updated.status === 'needs_review') {
        setDoc(updated)
        message.warning(
          'Это последний документ в очереди. Остались ошибки — исправьте их и сохраните ещё раз.',
        )
      } else {
        setDoc(null)
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось сохранить')
      throw error
    } finally {
      setSaving(false)
    }
  }

  const handleSkip = async () => {
    if (!doc) return
    try {
      const review = await loadQueue()
      const next = review.find((item) => item.id !== doc.id)
      if (next) {
        await loadDoc(next.id)
      } else {
        message.info('Больше документов в очереди нет')
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось загрузить очередь')
    }
  }

  const reviewed = Math.max(0, total - queue.length)
  const percent = total > 0 ? Math.round((reviewed / total) * 100) : 0

  if (loading) {
    return (
      <div className="boot" style={{ minHeight: 320 }}>
        <div className="boot__inner">
          <span className="boot__mark">
            <CheckCircleOutlined />
          </span>
          <span>Загружаем очередь…</span>
        </div>
      </div>
    )
  }

  if (!doc) {
    return (
      <div className="review-empty">
        <div className="review-empty__icon">
          <CheckCircleOutlined />
        </div>
        <h1 className="review-empty__title">Все документы проверены</h1>
        <p className="review-empty__sub">
          В очереди не осталось документов, требующих проверки.
        </p>
        <Button type="primary" onClick={() => navigate('/')}>
          К документам
        </Button>
      </div>
    )
  }

  const issueRows = issues?.rows ?? []
  const issuePageSize = 10
  const issuePageCount = Math.max(1, Math.ceil(issueRows.length / issuePageSize))
  const currentIssuePage = Math.min(issuePage, issuePageCount)
  const rowData =
    doc.document_type === 'cash_receipt'
      ? ((doc.result_json?.items as Array<Record<string, unknown>>) ?? [])
      : ((doc.result_json?.rows as Array<Record<string, unknown>>) ?? [])

  return (
    <div className="review">
      <div className="review__top">
        <div className="review__progress">
          <div className="review__eyebrow">Режим проверки</div>
          <h1 className="review__title">Проверка документов</h1>
          <div className="review__meter">
            <ProgressBar percent={percent} tone="active" showLabel={false} />
            <span className="review__count">
              Проверено {reviewed} из {total}
            </span>
          </div>
        </div>
        <div className="review__actions">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
            Выйти
          </Button>
          <Button
            icon={<UndoOutlined />}
            disabled={!dirty}
            onClick={() => tableRef.current?.revert()}
          >
            Отменить правки
          </Button>
          <Button icon={<StepForwardOutlined />} onClick={handleSkip}>
            Пропустить
          </Button>
          <Button
            type="primary"
            size="large"
            icon={<RightOutlined />}
            loading={saving}
            onClick={() => tableRef.current?.saveAndNext()}
          >
            Сохранить и следующий
          </Button>
        </div>
      </div>

      <div className="review__doc">
        <h2 className="review__doc-name">{doc.original_filename}</h2>
        <div className="review__doc-meta">
          <Pill tone="warning">{statusLabel[doc.status]}</Pill>
          <span>{typeLabel(doc.document_type)}</span>
        </div>
      </div>

      <div className="detail__grid">
        <section className="panel detail__pages">
          <div className="panel__head">
            <h2 className="panel__title">Страницы</h2>
            <span className="review__pages-count">{doc.pages.length}</span>
          </div>
          <div className="panel__body">
            {doc.pages.length === 0 ? (
              <Empty description="Ещё нет превью" />
            ) : (
              <div className="pages-grid">
                {doc.pages.map((page) => (
                  <div key={page.id} className="page-thumb">
                    <div className="page-thumb__label">
                      <span>Страница {page.page_number}</span>
                    </div>
                    <Image
                      src={page.image_url}
                      alt={`Страница ${page.page_number}`}
                      style={{ width: '100%', display: 'block' }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel detail__result">
          <div className="panel__body">
            <ResultTable
              ref={tableRef}
              documentType={doc.document_type}
              data={doc.result_json}
              saving={saving}
              showSaveBar={false}
              onDirtyChange={setDirty}
              onIssuesChange={setIssues}
              onSave={handleSave}
              onSaveAndNext={handleSaveAndNext}
            />
          </div>
        </section>
      </div>

      <section className="panel review__issues">
        <div className="panel__head">
          <h2 className="panel__title">Строки, где нужна проверка</h2>
          <span className="review__pages-count">{issueRows.length}</span>
        </div>
        {issues && issues.header.length > 0 && (
          <div className="panel__body">
            <Typography.Text type="warning">
              Итоги не сходятся: {issues.header.join('; ')}
            </Typography.Text>
          </div>
        )}
        {issueRows.length === 0 ? (
          <div className="panel__body">
            <Typography.Text type="secondary">
              Расхождений нет — можно сохранять.
            </Typography.Text>
          </div>
        ) : (
          <Table<{ index: number; messages: string[] }>
            className="doc-table"
            rowKey="index"
            dataSource={issueRows}
            pagination={{
              current: currentIssuePage,
              pageSize: issuePageSize,
              showSizeChanger: false,
              showTotal: (count) => `Всего ${count}`,
              onChange: (page) => setIssuePage(page),
            }}
            size="small"
            scroll={{ x: 640 }}
            onRow={(row) => ({
              onClick: () => tableRef.current?.scrollToRow(row.index),
              style: { cursor: 'pointer' },
            })}
            columns={[
              {
                title: 'Строка',
                dataIndex: 'index',
                width: 90,
                render: (index: number) => `№ ${index + 1}`,
              },
              {
                title: 'Позиция',
                key: 'position',
                width: 200,
                render: (_: unknown, row) => {
                  const data = rowData[row.index]
                  const label = data?.inventory_number ?? data?.name
                  return label ? String(label) : '—'
                },
              },
              {
                title: 'Проблема',
                dataIndex: 'messages',
                render: (messages: string[]) => messages.join('; '),
              },
            ]}
          />
        )}
      </section>
    </div>
  )
}
