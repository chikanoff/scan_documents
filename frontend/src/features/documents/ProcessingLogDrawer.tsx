import { Drawer, Timeline, Typography } from 'antd'
import dayjs from 'dayjs'
import type { ProcessingLogEntry } from '../../shared/api/types'
import { friendlyError } from '../../shared/friendlyError'

const STEP_LABEL: Record<string, string> = {
  queue: 'очередь',
  start: 'старт',
  render: 'страницы',
  chandra_health: 'проверка сервиса',
  ocr: 'чтение текста',
  fallback: 'запасной способ',
  detect: 'тип документа',
  json: 'таблица',
  html_to_json: 'сборка таблицы',
  merge: 'склейка',
  validate: 'проверка',
  images_to_json: 'запасное чтение',
  done: 'готово',
  crash: 'сбой',
}

interface Props {
  open: boolean
  onClose: () => void
  entries: ProcessingLogEntry[] | null | undefined
}

function colorFor(level: string): string {
  switch (level) {
    case 'error':
      return 'red'
    case 'warning':
      return 'orange'
    default:
      return 'green'
  }
}

export function ProcessingLogDrawer({ open, onClose, entries }: Props) {
  const items = [...(entries || [])].reverse()

  return (
    <Drawer title="Лог обработки" placement="right" width={460} open={open} onClose={onClose}>
      {items.length === 0 ? (
        <Typography.Text type="secondary">Пока нет записей</Typography.Text>
      ) : (
        <Timeline
          items={items.map((entry) => ({
            color: colorFor(entry.level),
            children: (
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {dayjs(entry.ts).isValid() ? dayjs(entry.ts).format('HH:mm:ss') : entry.ts}
                  {entry.step ? ` · ${STEP_LABEL[entry.step] ?? entry.step}` : ''}
                  {entry.progress != null ? ` · ${entry.progress}%` : ''}
                </Typography.Text>
                <div>
                  <Typography.Text>{friendlyError(entry.message)}</Typography.Text>
                </div>
              </div>
            ),
          }))}
        />
      )}
    </Drawer>
  )
}
