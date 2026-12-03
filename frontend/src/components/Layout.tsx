import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Award, BookOpen, CalendarClock, CalendarDays, ChevronRight, CloudUpload, GraduationCap, LayoutGrid, Moon, PanelsTopLeft, Sun } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { formatDate } from '../utils/academics'

const links = [
  { to: '/', label: 'Обзор', icon: LayoutGrid },
  { to: '/automats', label: 'Автоматы', icon: Award },
  { to: '/subjects', label: 'Предметы', icon: BookOpen },
  { to: '/deadlines', label: 'Сроки', icon: CalendarClock },
  { to: '/import', label: 'Подключение БАРС', icon: CloudUpload },
]

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return <nav className={mobile ? 'mobile-nav' : 'sidebar-nav'} aria-label="Основная навигация">
    {links.map(({ to, label, icon: Icon }, index) => <div key={to}>
      {!mobile && index === 0 && <p className="nav-label">Рабочее пространство</p>}
      {!mobile && to === '/import' && <p className="nav-label data-label">Данные</p>}
      <NavLink to={to} end className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
        <Icon size={19} aria-hidden="true" /><span>{mobile && to === '/import' ? 'БАРС' : label}</span>
      </NavLink>
    </div>)}
  </nav>
}

function Brand() {
  return <Link to="/" className="brand" aria-label="UniPilot, на обзор">
    <img src={import.meta.env.BASE_URL + 'pilot.svg'} alt="" width="36" height="36" />
    <span>UniPilot</span>
  </Link>
}

export function Layout({ children, today }: { children: ReactNode; today: string }) {
  const { pathname, hash } = useLocation()
  const title = links.find(link => link.to === pathname)?.label ?? 'Обзор'
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const [dark, setDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    document.title = title + ' — UniPilot'
    if (previousPath.current !== pathname) {
      main.current?.focus({ preventScroll: true })
      if (!hash) window.scrollTo(0, 0)
      previousPath.current = pathname
    }
    if (hash === '#file') document.getElementById('file')?.scrollIntoView?.({ block: 'start' })
  }, [pathname, hash, title])

  return <div className="app-shell">
    <a className="skip-link" href="#content">К содержанию</a>
    <aside className="sidebar">
      <Brand />
      <Navigation />
      <div className="sidebar-footer">
        <span className="profile-icon"><GraduationCap size={21} /></span>
        <div><strong>Студент МЭИ</strong><span>Личное пространство</span></div>
      </div>
    </aside>
    <div className="app-body">
      <header className="topbar">
        <div className="mobile-brand"><Brand /></div>
        <div className="breadcrumb"><PanelsTopLeft size={16} /><span>Рабочее пространство</span><ChevronRight size={14} /><strong>{title}</strong></div>
        <div className="topbar-actions">
          <span className="today"><CalendarDays size={16} /><time dateTime={today}>{formatDate(today, { day: 'numeric', month: 'long', year: 'numeric' })}</time></span>
          <div className="theme-control" role="group" aria-label="Тема оформления">
            <button type="button" aria-label="Светлая тема" title="Светлая тема" aria-pressed={!dark} onClick={() => setDark(false)}><Sun size={16} /></button>
            <button type="button" aria-label="Тёмная тема" title="Тёмная тема" aria-pressed={dark} onClick={() => setDark(true)}><Moon size={16} /></button>
          </div>
        </div>
      </header>
      <main id="content" ref={main} tabIndex={-1}><div className="page" key={pathname}>{children}</div></main>
    </div>
    <Navigation mobile />
  </div>
}
