import { useEffect, useRef } from 'react'
import { InboxOutlined } from '@ant-design/icons'
import { Upload } from 'antd'
import gsap from 'gsap'
import type { UploadProps } from 'antd'

interface Props {
  loading?: boolean
  onUpload: (files: File[]) => void
}

const FORMATS = ['PDF', 'JPG', 'PNG', 'WEBP', 'TIFF', 'BMP']

export function UploadZone({ loading, onUpload }: Props) {
  const ref = useRef<HTMLDivElement>(null)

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
    <div ref={ref} className="upload-card">
      <Upload.Dragger {...props}>
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="upload-card__title">Перетащите сканы сюда</p>
        <p className="upload-card__sub">
          Или нажмите, чтобы выбрать файлы. Каждый файл станет отдельным документом.
        </p>
        <div className="upload-card__formats">
          {FORMATS.map((format) => (
            <span key={format} className="upload-card__format">
              {format}
            </span>
          ))}
        </div>
      </Upload.Dragger>
    </div>
  )
}
