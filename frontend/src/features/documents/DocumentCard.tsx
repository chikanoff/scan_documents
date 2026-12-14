import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Alert,
  Button,
  Card,
  Col,
  Image,
  Input,
  Popconfirm,
  Progress,
  Row,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
  message,
  theme,
} from 'antd'
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  DownloadOutlined,
  FileSearchOutlined,
  SaveOutlined,
} from '@ant-design/icons'
import gsap from 'gsap'
import { api } from '../../shared/api/client'
import type { DocumentDetail } from '../../shared/api/types'
import { formatDuration, pipelineLabel, statusColor, statusLabel, typeLabel } from './labels'
import { ProcessingLogDrawer } from './ProcessingLogDrawer'
import { ResultTable } from './ResultTable'

interface Props {
  documentId: string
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
  const { token } = theme.useToken()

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
    gsap.fromTo(
      statusRef.current,
      { scale: 0.96, opacity: 0.4 },
      { scale: 1, opacity: 1, duration: 0.35, ease: 'power2.out' },
    )
  }, [doc?.status, doc?.progress])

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
        message.error('Некорректный JSON')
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
      <div style={{ display: 'grid', placeItems: 'center', minHeight: 280 }}>
        <Spin size="large" />
      </div>
    )
  }

  if (!doc) {
    return <Alert type="error" message="Документ не найден" />
  }

  const progressPercent = doc.status === 'pending' ? 0 : doc.progress ?? 0

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
        <Space>
          <Link to="/">
            <Button icon={<ArrowLeftOutlined />}>К списку</Button>
          </Link>
          <Typography.Title level={3} style={{ margin: 0 }}>
            {doc.original_filename}
          </Typography.Title>
        </Space>
        <Space wrap>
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
        </Space>
      </Space>

      <div ref={statusRef}>
        <Card
          style={{
            background: token.colorBgContainer,
            borderColor: token.colorBorderSecondary,
          }}
        >
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Space size="middle" wrap>
              <Tag color={statusColor[doc.status]}>{statusLabel[doc.status]}</Tag>
              <Typography.Text>Тип: {typeLabel(doc.document_type)}</Typography.Text>
              <Typography.Text>
                Пайплайн: {pipelineLabel(doc.ocr_engine, doc.json_engine, doc.engine)}
              </Typography.Text>
              <Typography.Text>Время: {formatDuration(doc.duration_seconds)}</Typography.Text>
              {active && <Spin size="small" />}
            </Space>
            <Progress
              percent={progressPercent}
              status={
                doc.status === 'error'
                  ? 'exception'
                  : active
                    ? 'active'
                    : doc.status === 'needs_review'
                      ? 'normal'
                      : 'success'
              }
            />
            {(doc.ocr_engine || doc.json_engine) && (
              <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                OCR / HTML: <strong>{doc.ocr_engine === 'chandra' ? 'Chandra' : doc.ocr_engine === 'openrouter' ? 'OpenRouter' : '—'}</strong>
                {' · '}
                JSON:{' '}
                <strong>
                  {doc.json_engine === 'openrouter'
                    ? 'Qwen / OpenRouter'
                    : doc.json_engine === 'chandra'
                      ? 'Chandra'
                      : '—'}
                </strong>
              </Typography.Paragraph>
            )}
          </Space>
        </Card>
      </div>

      {doc.validation_errors && doc.validation_errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="Нужна проверка"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {doc.validation_errors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          }
        />
      )}

      {doc.error_message && (
        <Alert type="error" showIcon message="Сообщение обработки" description={doc.error_message} />
      )}

      <Row gutter={[20, 20]}>
        <Col xs={24} lg={10}>
          <Card title="Страницы" style={{ background: token.colorBgContainer }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              {doc.pages.length === 0 && <Typography.Text type="secondary">Ещё нет превью</Typography.Text>}
              {doc.pages.map((page) => (
                <div key={page.id}>
                  <Typography.Text type="secondary">Страница {page.page_number}</Typography.Text>
                  <Image
                    src={page.image_url}
                    alt={`Страница ${page.page_number}`}
                    style={{ width: '100%', borderRadius: 12, marginTop: 8 }}
                  />
                </div>
              ))}
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={14}>
          <Card style={{ background: token.colorBgContainer }}>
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
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <Input.TextArea
                        value={jsonText}
                        onChange={(event) => setJsonText(event.target.value)}
                        autoSize={{ minRows: 16, maxRows: 28 }}
                        style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
                      />
                      <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={saveJson}>
                        Сохранить JSON
                      </Button>
                    </Space>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>

      <ProcessingLogDrawer
        open={logOpen}
        onClose={() => setLogOpen(false)}
        entries={doc.processing_log}
      />
    </Space>
  )
}
