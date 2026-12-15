import { useEffect, useRef } from 'react'
import { InboxOutlined } from '@ant-design/icons'
import { Upload, Typography, theme } from 'antd'
import gsap from 'gsap'
import type { UploadProps } from 'antd'

interface Props {
  loading?: boolean
  onUpload: (files: File[]) => void
}

export function UploadZone({ loading, onUpload }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const { token } = theme.useToken()

  useEffect(() => {
    if (!ref.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.fromTo(
      ref.current,
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
    )
  }, [])

  const props: UploadProps = {
    multiple: true,
    showUploadList: false,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff,.bmp',
    disabled: loading,
    // Ant Design вызывает beforeUpload на каждый файл одной выборки.
    // Грузим один раз — когда дошли до последнего файла в списке.
    beforeUpload: (file, fileList) => {
      const last = fileList[fileList.length - 1]
      if (last && file.uid === last.uid) {
        onUpload([...fileList])
      }
      return false
    },
  }

  return (
    <div ref={ref}>
      <Upload.Dragger
        {...props}
        style={{
          background: token.colorBgContainer,
          borderRadius: token.borderRadiusLG,
          borderColor: token.colorBorder,
          padding: '12px 8px',
        }}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined style={{ color: token.colorPrimary }} />
        </p>
        <Typography.Title level={4} style={{ marginTop: 0 }}>
          Загрузите PDF или изображения
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          Чеки и ведомости взвешивания. Можно несколько файлов сразу — каждый станет отдельным
          документом.
        </Typography.Paragraph>
      </Upload.Dragger>
    </div>
  )
}
