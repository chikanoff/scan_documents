import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Button, Empty, Image, Input, Popconfirm, Tabs, Typography, message } from 'antd'
import {
  ApiOutlined,
  AppstoreOutlined,
  ArrowLeftOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  FileSearchOutlined,
  SaveOutlined,
} from '@ant-design/icons'
import gsap from 'gsap'
import { api } from '../../shared/api/client'
import type { DocumentDetail, DocumentStatus } from '../../shared/api/types'
import { friendlyError } from '../../shared/friendlyError'
import { formatDuration, pipelineLabel, statusLabel, typeLabel } from './labels'
import { ProcessingLogDrawer } from './ProcessingLogDrawer'
import { ResultTable } from './ResultTable'
import { Pill, type Tone } from '../../shared/ui/Pill'
import { ProgressBar } from '../../shared/ui/ProgressBar'

interface Props {
  documentId: string
}

const STATUS_TONE: Record<DocumentStatus, Tone> = {
  pending: 'neutral',
  processing: 'active',
  ready: 'success',
  needs_review: 'warning',
  error: 'error',
}

export function DocumentCard({ documentId }: Props) {
  const navigate = useNavigate()
  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [jsonText, setJsonText] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const statusRef = useRef<HTMLDivElement>(null)

  const load = async () => {
    const data = await api.getDocument(documentId)
    setDoc(data)
    setJsonText(JSON.stringify(data.result_json ?? {}, null, 2))
  }

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        setLoading(true)
        await load()
      } catch (error) {
        message.error(error instanceof Error ? error.message : 'Не удалось загрузить документ')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [documentId])

  useEffect(() => {
    if (!doc) return
    if (doc.status !== 'pending' && doc.status !== 'processing') return
    const timer = window.setInterval(() => {
      load().catch(() => undefined)
    }, 1500)
    return () => window.clearInterval(timer)
  }, [doc?.status, documentId])

  useEffect(() => {
    if (!statusRef.current || !doc) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.fromTo(
      statusRef.current,
      { scale: 0.98, opacity: 0.5 },
      { scale: 1, opacity: 1, duration: 0.35, ease: 'power2.out' },
    )
  }, [doc?.status])

  const active = useMemo(
    () => doc?.status === 'pending' || doc?.status === 'processing',
    [doc?.status],
  )

  const saveData = async (payload: Record<string, unknown>, label = 'Данные') => {
    try {
      setSaving(true)
      const updated = await api.patchDocument(documentId, payload)
      setDoc(updated)
      setJsonText(JSON.stringify(updated.result_json ?? {}, null, 2))
      message.success(`${label} сохранены`)
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось сохранить')
      throw error
    } finally {
      setSaving(false)
    }
  }

  const saveJson = async () => {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>
      await saveData(parsed, 'JSON')
    } catch (error) {
      if (error instanceof SyntaxError) {
        message.error('В тексте JSON ошибка, сохранить не удалось. Проверьте запятые и скобки.')
      }
    }
  }

  const onDelete = async () => {
    try {
      setDeleting(true)
      await api.deleteDocument(documentId)
      message.success('Документ удалён')
      navigate('/')
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Не удалось удалить')
    } finally {
      setDeleting(false)
    }
  }

  if (loading && !doc) {
    return (
      <div className="boot" style={{ minHeight: 320 }}>
        <div className="boot__inner">
          <span className="boot__mark">
            <FileSearchOutlined />
          </span>
          <span>Загружаем документ…</span>
        </div>
      </div>
    )
  }

  if (!doc) {
    return <Alert type="error" message="Документ не найден" />
  }

  const tone = STATUS_TONE[doc.status]
  const progressPercent =
    doc.status === 'pending'
      ? 0
      : doc.progress ?? (doc.status === 'ready' || doc.status === 'needs_review' ? 100 : 0)

  return (
    <div>
      <div className="detail__top">
        <Link to="/" className="back-link">
          <ArrowLeftOutlined />
          К списку
        </Link>
        <div className="detail__actions">
          <Button icon={<FileSearchOutlined />} onClick={() => setLogOpen(true)}>
            Лог обработки
          </Button>
          <Button
            icon={<DownloadOutlined />}
            href={api.downloadJsonUrl(doc.id)}
            disabled={!doc.result_json}
          >
            JSON
          </Button>
          <Button
            icon={<DownloadOutlined />}
            href={api.downloadXlsxUrl(doc.id)}
            disabled={!doc.result_json}
          >
            Excel
          </Button>
          <Popconfirm
            title="Удалить документ?"
            description="Будут удалены запись и файлы на диске."
            okText="Удалить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            onConfirm={onDelete}
          >
            <Button danger icon={<DeleteOutlined />} loading={deleting}>
              Удалить
            </Button>
          </Popconfirm>
        </div>
      </div>

      <div className="detail__head">
        <h1 className="detail__title">{doc.original_filename}</h1>
        <div className="detail__meta">
          <Pill tone={tone}>{statusLabel[doc.status]}</Pill>
          <span>{typeLabel(doc.document_type)}</span>
          <span className="detail__meta-sep">·</span>
          <span>{pipelineLabel(doc.ocr_engine, doc.json_engine, doc.engine)}</span>
        </div>
      </div>

      <div ref={statusRef} className={`status-hero status-hero--${tone}`}>
        <div className="status-hero__head">
          <div>
            <div className="status-hero__eyebrow">Статус обработки</div>
            <div className="status-hero__status">{statusLabel[doc.status]}</div>
          </div>
          <div className="status-hero__pct">{progressPercent}%</div>
        </div>
        <ProgressBar percent={progressPercent} tone={tone} active={active} showLabel={false} />
        <div className="status-hero__meta">
          <span className="status-hero__meta-item">
            <AppstoreOutlined />
            {typeLabel(doc.document_type)}
          </span>
          <span className="status-hero__meta-item">
            <ApiOutlined />
            {pipelineLabel(doc.ocr_engine, doc.json_engine, doc.engine)}
          </span>
          <span className="status-hero__meta-item">
            <ClockCircleOutlined />
            {formatDuration(doc.duration_seconds)}
          </span>
        </div>
      </div>

      {doc.validation_errors &&
        doc.validation_errors.length > 0 &&
        doc.document_type !== 'weighing_sheet_306' &&
        doc.document_type !== 'cash_receipt' && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 20 }}
          message="Нужна проверка"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {doc.validation_errors.map((item, index) => (
                <li key={`${index}-${item}`}>{friendlyError(item)}</li>
              ))}
            </ul>
          }
        />
      )}

      {doc.error_message &&
        !(doc.result_json && /html|несостыковк/i.test(doc.error_message)) && (
        <Alert
          type={doc.status === 'error' ? 'error' : 'warning'}
          showIcon
          style={{ marginBottom: 20 }}
          message={doc.status === 'error' ? 'Не удалось обработать' : 'Обратите внимание'}
          description={friendlyError(doc.error_message)}
        />
      )}

      <div className="detail__grid">
        <section className="panel detail__pages">
          <div className="panel__head">
            <h2 className="panel__title">Страницы</h2>
            <Typography.Text type="secondary">{doc.pages.length}</Typography.Text>
          </div>
          <div className="panel__body">
            {doc.pages.length === 0 ? (
              <Empty description="Ещё нет превью" />
            ) : (
              <div className="pages-stack">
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
            <Tabs
              items={[
                {
                  key: 'table',
                  label: 'Таблица',
                  children: (
                    <ResultTable
                      documentType={doc.document_type}
                      data={doc.result_json}
                      saving={saving}
                      onSave={(payload) => saveData(payload, 'Таблица')}
                    />
                  ),
                },
                {
                  key: 'json',
                  label: 'JSON',
                  children: (
                    <div style={{ display: 'grid', gap: 12 }}>
                      <Input.TextArea
                        value={jsonText}
                        onChange={(event) => setJsonText(event.target.value)}
                        autoSize={{ minRows: 16, maxRows: 28 }}
                        style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
                      />
                      <Button
                        type="primary"
                        icon={<SaveOutlined />}
                        loading={saving}
                        onClick={saveJson}
                        style={{ justifySelf: 'start' }}
                      >
                        Сохранить JSON
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </section>
      </div>

      <ProcessingLogDrawer
        open={logOpen}
        onClose={() => setLogOpen(false)}
        entries={doc.processing_log}
      />
    </div>
  )
}
