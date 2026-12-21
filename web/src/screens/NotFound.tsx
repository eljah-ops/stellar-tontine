import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui'

export function NotFound() {
  return (
    <EmptyState title="Page introuvable" action={<Link to="/" className="btn">Retour aux cercles</Link>}>
      Cette adresse ne correspond à aucun écran.
    </EmptyState>
  )
}
