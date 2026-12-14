import { useParams } from 'react-router-dom'
import { DocumentCard } from '../features/documents/DocumentCard'

export function DocumentDetailPage() {
  const { id } = useParams()
  if (!id) {
    return null
  }
  return <DocumentCard documentId={id} />
}
