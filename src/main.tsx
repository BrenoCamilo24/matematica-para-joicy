import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeftToLine,
  ArrowRightFromLine,
  BookHeart,
  BookMarked,
  BookOpen,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Compass,
  Menu,
  Moon,
  PencilRuler,
  Settings2,
  Sprout,
  Star,
  Sun,
  Timer,
  TriangleAlert,
  WifiOff,
  X,
} from 'lucide-react'
import { Emblem } from './Brand'
import { initDB, put, saveError, useRows, useSaveStatus, type Row } from './db'
import { applyUpdate, startPWA, usePWA } from './pwa'
import { Review } from './Review'
import { calendarDistance, asLocalDate } from './calendar'
import './theme.css'
const Day = lazy(() => import('./study/Day').then((m) => ({ default: m.Day })))
const Errors = lazy(() => import('./study/Errors').then((m) => ({ default: m.Errors })))
const Focus = lazy(() => import('./focus/Focus').then((m) => ({ default: m.Focus })))
const FloatingTimer = lazy(() => import('./focus/Focus').then((m) => ({ default: m.FloatingTimer })))
const Journey = lazy(() => import('./journey/Journey').then((m) => ({ default: m.Journey })))
const Reader = lazy(() => import('./pdf/Reader').then((m) => ({ default: m.Reader })))
const Materials = lazy(() => import('./pdf/Reader').then((m) => ({ default: m.Materials })))
const Tools = lazy(() => import('./tools').then((m) => ({ default: m.Tools })))
const Settings = lazy(() => import('./Settings').then((m) => ({ default: m.Settings })))
const Help = lazy(() => import('./Settings').then((m) => ({ default: m.Help })))
const Backup = lazy(() => import('./backup').then((m) => ({ default: m.Backup })))
const nav = [
  ['revisao', 'Revisão', BookOpen],
  ['jornada', 'Jornada', Compass],
  ['foco', 'Foco', Timer],
] as const
const support = [
  ['favoritos', 'Favoritos', Star],
  ['erros', 'Caderno de erros', BookMarked],
  ['ferramentas', 'Ferramentas', PencilRuler],
] as const
const labels: Record<string, string> = {
  revisao: 'Revisão',
  favoritos: 'Favoritos',
  erros: 'Caderno de erros',
  ferramentas: 'Ferramentas',
  foco: 'Foco',
  jornada: 'Jornada',
  configuracoes: 'Configurações',
  backup: 'Transferência e backup',
  pdf: 'Leitura de PDF',
  materiais: 'Materiais',
  ajuda: 'Guia de estudo',
}
const days = Array.from({ length: 9 }, (_, i) => i + 1)
function Side({
  route,
  day,
  s,
  collapsed,
  collapse,
  close,
}: {
  route: string
  day: number
  s: Row
  collapsed: boolean
  collapse: () => void
  close: () => void
}) {
  const current = calendarDistance(asLocalDate(s.startDate), new Date()) + 1
  function link([id, title, Icon]: (typeof nav | typeof support)[number]) {
    const active = route === id || (id === 'revisao' && ['dia', 'pdf'].includes(route))
    return (
      <a
        key={id}
        href={'#/' + id}
        onClick={close}
        className={'nav-item' + (active ? ' selected' : '')}
        title={title}
        aria-current={active ? 'page' : undefined}
      >
        <Icon size={19} />
        <span>{title}</span>
        {active && <i />}
      </a>
    )
  }
  return (
    <>
      <div className="sidebar-head">
        <a
          className="brand"
          href="#/revisao"
          onClick={close}
          aria-label={'Matemática para ' + s.studentName}
        >
          <Emblem />
          <span>
            Matemática<small>para {s.studentName}</small>
          </span>
        </a>
        <button className="close-mobile" onClick={close} aria-label="Fechar menu">
          <X size={20} />
        </button>
      </div>
      <div className="sidebar-body">
        <div className="side-label">Meu espaço</div>
        <nav aria-label="Seções principais">{nav.map(link)}</nav>
        <div className="sidebar-rule" />
        <div className="side-label">Biblioteca</div>
        <nav aria-label="Acessos à biblioteca">{support.map(link)}</nav>
        <div className="sidebar-rule" />
        <div className="side-label">Dias de revisão</div>
        <div className="side-days">
          {days.map((n) => (
            <a
              href={'#/dia/' + n}
              title={'Abrir dia ' + n}
              aria-label={'Abrir dia ' + n}
              aria-current={route === 'dia' && n === day ? 'page' : undefined}
              className={
                (route === 'dia' && n === day ? 'active ' : '') + (n === current ? 'current' : '')
              }
              key={n}
              onClick={close}
            >
              {String(n).padStart(2, '0')}
            </a>
          ))}
        </div>
      </div>
      <div className="sidebar-bottom">
        <div className="side-love">
          <Sprout size={22} />
          <em>{s.subtitle}</em>
        </div>
        <div className="sidebar-rule" />
        <a
          className={'nav-item' + (route === 'configuracoes' ? ' selected' : '')}
          href="#/configuracoes"
          onClick={close}
          title="Configurações"
        >
          <Settings2 size={18} />
          <span>Configurações</span>
        </a>
        <button
          className="nav-item collapse-nav"
          onClick={collapse}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {collapsed ? <ArrowRightFromLine size={17} /> : <ArrowLeftToLine size={17} />}
          <span>Recolher menu</span>
        </button>
      </div>
    </>
  )
}
function Loading() {
  return (
    <div className="loading-state" role="status">
      <Sprout size={21} />
      Carregando o caderno…
    </div>
  )
}
class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <div className="panel">
        <TriangleAlert />
        <h2>Não foi possível abrir esta tela</h2>
        <p>Os dados gravados continuam no dispositivo. Tente recarregar o aplicativo.</p>
        <button className="btn" onClick={() => location.reload()}>
          Tentar novamente
        </button>{' '}
        <a className="btn" href="#/revisao">
          Voltar à revisão
        </a>
      </div>
    ) : (
      this.props.children
    )
  }
}
function App() {
  const [hash, setHash] = useState(() => location.hash),
    [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [message, setMessage] = useState(''),
    [tip, setTip] = useState(false)
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/')
  const route = parts[0] || 'revisao',
    day = Number(parts[1]),
    s = useRows('settings')[0]
  const status = useSaveStatus(),
    pwa = usePWA(),
    ref = useRef<HTMLElement>(null),
    previous = useRef(hash)
  useEffect(() => {
    const cb = () => {
      setHash(location.hash)
      setMobile(false)
      setTip(false)
    }
    window.addEventListener('hashchange', cb)
    return () => window.removeEventListener('hashchange', cb)
  }, [])
  useEffect(() => {
    if (previous.current !== hash) {
      previous.current = hash
      window.scrollTo(0, 0)
      ref.current?.focus({ preventScroll: true })
    }
  }, [hash])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobile(false)
        setTip(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = s.theme || 'auto'
    document.documentElement.dataset.motion = s.reducedMotion ? 'reduced' : 'system'
    document.documentElement.style.fontSize = (s.textSize || 100) + '%'
    document.title =
      (route === 'dia' ? 'Dia ' + day : labels[route] || 'Revisão') +
      ' · Matemática para ' +
      s.studentName
  }, [s, route, day])
  const saveTheme = async () => {
    const isDark =
      s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
    try {
      await put('settings', 'settings', { theme: isDark ? 'light' : 'dark' })
    } catch (e) {
      setMessage(String(e))
    }
  }
  useEffect(() => {
    const m = matchMedia('(max-width:760px)')
    const adapt = () => {
      if (m.matches) setCollapsed(false)
      else setMobile(false)
    }
    adapt()
    m.addEventListener('change', adapt)
    return () => m.removeEventListener('change', adapt)
  }, [])
  useEffect(() => {
    if (!mobile) return
    const drawer = document.querySelector<HTMLElement>('.sidebar')
    const opener = document.activeElement as HTMLElement
    drawer?.querySelector<HTMLButtonElement>('.close-mobile')?.focus()
    const restrict = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !drawer) return
      const items = [...drawer.querySelectorAll<HTMLElement>('a[href],button')].filter(
        (el) => el.offsetParent !== null,
      )
      if (e.shiftKey && document.activeElement === items[0]) {
        e.preventDefault()
        items.at(-1)?.focus()
      } else if (!e.shiftKey && items.at(-1) === document.activeElement) {
        e.preventDefault()
        items[0]?.focus()
      }
    }
    document.addEventListener('keydown', restrict)
    return () => {
      document.removeEventListener('keydown', restrict)
      if (document.activeElement === document.body || drawer?.contains(document.activeElement))
        opener?.focus()
    }
  }, [mobile])
  const selected = nav.some(([k]) => k === route) ? route : 'revisao'
  const title = route === 'dia' ? 'Dia ' + day : labels[route] || 'Página não encontrada'
  let page: ReactNode
  switch (route) {
    case 'revisao':
    case 'favoritos':
      page = <Review key={route} settings={s} favorites={route === 'favoritos'} />
      break
    case 'jornada':
      page = <Journey />
      break
    case 'foco':
      page = <Focus />
      break
    case 'dia':
      page = days.includes(day) ? <Day key={day} day={day} /> : null
      break
    case 'pdf':
      page =
        parts[1] && ['theory', 'questions', 'answers'].includes(parts[2]) ? (
          <Reader topicId={parts[1]} slot={parts[2]} />
        ) : null
      break
    case 'materiais':
      page = <Materials />
      break
    case 'erros':
      page = <Errors />
      break
    case 'ferramentas':
      page = <Tools key={hash} tool={parts[1] || ''} />
      break
    case 'configuracoes':
      page = <Settings settings={s} />
      break
    case 'backup':
      page = <Backup />
      break
    case 'ajuda':
      page = <Help />
      break
  }
  return (
    <div className={'app-shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '')}>
      <a
        className="skip-link"
        href="#principal"
        onClick={(e) => {
          e.preventDefault()
          ref.current?.focus()
        }}
      >
        Pular para o conteúdo
      </a>
      {mobile && (
        <button
          tabIndex={-1}
          className="side-veil"
          aria-label="Fechar navegação"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar" aria-label="Navegação do caderno">
        <Side
          route={route}
          day={day}
          s={s}
          collapsed={collapsed}
          collapse={() => setCollapsed(!collapsed)}
          close={() => setMobile(false)}
        />
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="crumbs">
            <button
              className="mobile-menu icon-btn"
              onClick={() => setMobile(true)}
              aria-expanded={mobile}
              aria-label="Abrir menu"
            >
              <Menu size={21} />
            </button>
            <BookOpen size={17} className="crumb-book" />
            <a href="#/revisao">Caderno de estudos</a>
            <ChevronRight size={13} />
            <strong className={route === 'revisao' ? 'home-crumb' : ''}>{title}</strong>
            {route === 'revisao' && (
              <span className="mobile-brand">
                Matemática para {s.studentName}
                <em>{s.subtitle}</em>
              </span>
            )}
          </div>
          <div className="top-actions">
            <span className={'save-label ' + status} aria-live="polite">
              {pwa.offline ? (
                <WifiOff size={16} />
              ) : status === 'error' ? (
                <TriangleAlert size={16} />
              ) : (
                <CheckCheck size={16} />
              )}
              <span>
                {pwa.offline
                  ? 'Offline'
                  : status === 'saving'
                    ? 'Salvando…'
                    : status === 'error'
                      ? 'Falha ao salvar'
                      : 'Armazenamento local'}
              </span>
            </span>
            <div className="header-rule" />
            <button
              className="icon-btn theme-btn"
              aria-label="Alternar tema claro ou escuro"
              onClick={() => void saveTheme()}
            >
              {s.theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              className={'icon-btn help-btn' + (!s.introSeen ? ' new' : '')}
              title="Primeiros passos"
              aria-expanded={tip}
              aria-label="Primeiros passos"
              onClick={() => setTip(!tip)}
            >
              <CircleHelp size={18} />
            </button>
            <a className="avatar" href="#/configuracoes" aria-label={'Perfil de ' + s.studentName}>
              {(s.studentName || 'J')[0].toUpperCase()}
            </a>
          </div>
          {tip && (
            <div className="guide-pop">
              <span className="icon-box green">
                <Sprout />
              </span>
              <h2>Seu primeiro dia de revisão</h2>
              <p>
                Abra um dia para nomear os conteúdos, adicionar PDFs e cadastrar a quantidade de
                questões.
              </p>
              <div className="button-row">
                <a
                  className="btn primary"
                  href="#/ajuda"
                  onClick={() => {
                    void put('settings', 'settings', { introSeen: true }).catch((e) =>
                      setMessage(String(e)),
                    )
                  }}
                >
                  Ver guia
                </a>
                <button
                  className="btn"
                  onClick={() => {
                    setTip(false)
                    void put('settings', 'settings', { introSeen: true }).catch((e) =>
                      setMessage(String(e)),
                    )
                  }}
                >
                  Pular
                </button>
              </div>
            </div>
          )}
        </header>
        <main className={'main-area route-' + route} ref={ref} tabIndex={-1} id="principal">
          {pwa.updateAvailable && route !== 'configuracoes' && (
            <div className="update-note">
              <span>Uma atualização do caderno está pronta.</span>
              <button
                className="btn small"
                disabled={pwa.busy || status === 'saving'}
                onClick={applyUpdate}
              >
                Aplicar atualização
              </button>
            </div>
          )}
          {(status === 'error' || message) && (
            <div className="notice error" role="alert">
              {message || saveError()}
            </div>
          )}
          {pwa.offline && (
            <div className="offline-note">
              <WifiOff size={16} />
              Você está offline. Os materiais salvos continuam disponíveis.
            </div>
          )}
          <Suspense fallback={null}>
            <FloatingTimer />
          </Suspense>
          <ErrorBoundary key={hash}>
            <Suspense fallback={<Loading />}>
              {page || (
                <div className="panel">
                  <h1>Página não encontrada</h1>
                  <a className="btn" href="#/revisao">
                    Voltar ao plano de revisão
                  </a>
                </div>
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <nav className="mobile-tabs" aria-label="Navegação principal no celular">
        {nav.map(([id, label, Icon]) => (
          <a
            className={selected === id ? 'active' : ''}
            aria-current={selected === id ? 'page' : undefined}
            key={id}
            href={'#/' + id}
          >
            <Icon size={20} />
            {label}
          </a>
        ))}
      </nav>
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
root.render(<Loading />)
initDB()
  .then(() => {
    root.render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    )
    void startPWA()
  })
  .catch(() =>
    root.render(
      <section className="panel boot-error">
        <BookHeart />
        <h1>Não foi possível abrir o caderno</h1>
        <p>
          Verifique o espaço disponível e as permissões de armazenamento do navegador. Depois, tente
          abrir novamente.
        </p>
        <button className="btn" onClick={() => location.reload()}>
          Tentar novamente
        </button>
      </section>,
    ),
  )
