import { Drawer, Timeline, Typography, theme } from 'antd'
import dayjs from 'dayjs'
import type { ProcessingLogEntry } from '../../shared/api/types'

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
  const { token } = theme.useToken()
  const items = [...(entries || [])].reverse()

  return (
    <Drawer
      title="Лог обработки"
      placement="right"
      width={460}
      open={open}
      onClose={onClose}
      styles={{ body: { background: token.colorBgLayout } }}
    >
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
                  {entry.step ? ` · ${entry.step}` : ''}
                  {entry.progress != null ? ` · ${entry.progress}%` : ''}
                </Typography.Text>
                <div>
                  <Typography.Text>{entry.message}</Typography.Text>
                </div>
              </div>
            ),
          }))}
        />
      )}
    </Drawer>
  )
}
