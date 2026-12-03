import { CloudUpload, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'

export function PageHeading({ title, children }: { title: string; children: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1><p>{children}</p></div>
}

export function ImportLink({ children = 'Подключить БАРС' }: { children?: ReactNode }) {
  return <Link className="primary-button" to="/import"><CloudUpload size={17} />{children}</Link>
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children: ReactNode; action?: boolean }) {
  return <div className="empty-state">
    <span className="empty-icon"><Icon size={27} strokeWidth={1.6} /></span>
    <h3>{title}</h3><p>{children}</p>{action && <ImportLink>К подключению БАРС</ImportLink>}
  </div>
}
