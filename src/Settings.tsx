import { useEffect, useState, type FormEvent } from 'react'
import {
  ArchiveRestore,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  CloudDownload,
  Database,
  Download,
  FileStack,
  Heart,
  Laptop,
  Paintbrush,
  ShieldCheck,
  Smartphone,
  Sun,
  UserRound,
} from 'lucide-react'
import { DB_VERSION, put, resetDB, useRows, useSaveStatus, type Row } from './db'
import { applyUpdate, checkForUpdate, usePWA } from './pwa'
export const helpLinks = [
  [
    'Organize seu plano',
    'Abra o dia e toque em Editar conteúdo. Altere o título, escolha o dia ou ajuste a ordem.',
  ],
  [
    'Adicione os materiais',
    'Toque em Teoria, Questões ou Gabarito e selecione um PDF no aplicativo Arquivos.',
  ],
  [
    'Resolva e confira',
    'Cadastre a quantidade de questões. Selecione um número para registrar a resolução, consultar o gabarito e marcar a correção ou uma dúvida.',
  ],
  [
    'Registre o tempo de estudo',
    'Em Foco, escolha a modalidade e inicie o cronômetro. Você pode continuar estudando em outra seção.',
  ],
  [
    'Leve os dados para outro aparelho',
    'Nas configurações, abra Transferência e backup. Exporte o arquivo .mathbackup e importe-o no outro dispositivo.',
  ],
]
export function Help() {
  return (
    <div className="settings-page">
      <h1>Guia de estudo</h1>
      <div className="panel">
        <h2>Primeiros passos</h2>
        <ol className="guide-list">
          {helpLinks.map(([title, txt]) => (
            <li key={title}>
              <strong>{title}</strong>
              <p>{txt}</p>
            </li>
          ))}
        </ol>
        <a className="btn primary" href="#/revisao">
          <BookOpen size={16} />
          Abrir revisão
        </a>
      </div>
      <Installation />
    </div>
  )
}
function Installation() {
  return (
    <section className="panel">
      <div className="panel-title">
        <Smartphone />
        <h2>Instalar no iPad ou iPhone</h2>
      </div>
      <ol className="guide-list compact">
        <li>
          Abra o endereço publicado no <b>Safari</b>, com internet.
        </li>
        <li>
          Toque em <b>Compartilhar</b>. Em algumas versões, a opção fica no menu de mais ações.
        </li>
        <li>
          Selecione <b>Adicionar à Tela de Início</b>. Se necessário, role a lista de ações.
        </li>
        <li>
          Ative <b>Abrir como App da Web</b>, se disponível, e toque em <b>Adicionar</b>.
        </li>
        <li>Abra o ícone criado e aguarde a indicação de disponibilidade offline em Configurações.</li>
      </ol>
      <p className="muted">
        A instalação funciona pelo Safari, sem App Store, Xcode, conta de desenvolvedor ou servidor
        próprio. O iOS pode liberar armazenamento local. Guarde backups em Arquivos.
      </p>
    </section>
  )
}
const tabs = [
  ['perfil', 'Perfil', UserRound],
  ['plano', 'Planejamento', CalendarDays],
  ['aparencia', 'Aparência', Paintbrush],
  ['dados', 'Dados locais', Database],
  ['instalar', 'Instalação', Download],
] as const
function groupDraft(s: Row) {
  return {
    studentName: s.studentName,
    address: s.address,
    subtitle: s.subtitle,
    motivation: s.motivation !== false,
    motivationText: s.motivationText || 'Um conteúdo de cada vez, no seu ritmo.',
    startDate: s.startDate,
    examDate: s.examDate,
    dailyGoal: s.dailyGoal,
    focusMinutes: s.focusMinutes,
    breakMinutes: s.breakMinutes,
  }
}
function byteSize(value: number) {
  return (value / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB'
}
export function Settings({ settings: s }: { settings: Row }) {
  const [tab, setTab] = useState('perfil'),
    [draft, setDraft] = useState(() => groupDraft(s)),
    [msg, setMsg] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false)
  const [storage, setStorage] = useState<StorageEstimate>({}),
    [confirmReset, setConfirmReset] = useState(false),
    [resetText, setResetText] = useState('')
  const pwa = usePWA(),
    saving = useSaveStatus(),
    assets = useRows('asset'),
    transfers = useRows('transfer'),
    docs = useRows('document')
  useEffect(() => {
    if (tab === 'dados')
      navigator.storage
        ?.estimate?.()
        .then(setStorage)
        .catch(() => {})
  }, [tab, assets])
  const update = (key: string, value: unknown) => setDraft((old) => ({ ...old, [key]: value }))
  const run = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true)
    setMsg('')
    setErr('')
    try {
      await fn()
      setMsg(success)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Falha ao salvar a alteração.')
    } finally {
      setBusy(false)
    }
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (tab === 'perfil')
      void run(
        () =>
          put('settings', 'settings', {
            studentName: draft.studentName.trim(),
            address: draft.address.trim(),
            subtitle: draft.subtitle.trim(),
            motivation: draft.motivation,
            motivationText: draft.motivationText.trim(),
          }),
        'Perfil salvo neste dispositivo.',
      )
    else
      void run(
        () =>
          put('settings', 'settings', {
            startDate: draft.startDate,
            examDate: draft.examDate,
            dailyGoal: Number(draft.dailyGoal),
            focusMinutes: Number(draft.focusMinutes),
            breakMinutes: Number(draft.breakMinutes),
          }),
        'Planejamento salvo neste dispositivo.',
      )
  }
  function textField(
    key: keyof ReturnType<typeof groupDraft>,
    label: string,
    type = 'text',
    required = true,
    min?: number,
    max?: number,
  ) {
    return (
      <label className="field" key={key}>
        <span>{label}</span>
        <input
          value={String(draft[key])}
          type={type}
          required={required}
          min={min}
          max={max}
          pattern={type === 'text' && required ? '.*\\S.*' : undefined}
          maxLength={type === 'text' ? 180 : undefined}
          onChange={(e) => update(key, e.target.value)}
        />
      </label>
    )
  }
  const lastBackup = transfers
    .filter((r) => r.direction === 'export')
    .sort((a, b) => b.at.localeCompare(a.at))[0]?.at
  const size = assets.reduce((a, r) => a + (r.blob?.size || r.size || 0), 0)
  return (
    <div className="settings-page">
      <h1>Configurações</h1>
      <div className="settings-tabs">
        {tabs.map(([id, name, Icon]) => (
          <button
            className={tab === id ? 'active' : ''}
            onClick={() => {
              setTab(id)
              setMsg('')
              setErr('')
            }}
            key={id}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </div>
      {tab === 'perfil' && (
        <form className="panel" onSubmit={save}>
          <div className="panel-title">
            <Heart />
            <h2>Perfil e personalização</h2>
          </div>
          <div className="form-grid">
            {textField('studentName', 'Nome da aluna')}
            {textField('address', 'Forma de tratamento')}
            {textField('subtitle', 'Subtítulo', 'text', false)}
          </div>
          <label className="check-field">
            <input
              type="checkbox"
              checked={draft.motivation}
              onChange={(e) => update('motivation', e.target.checked)}
            />
            Exibir mensagem de incentivo
          </label>
          {draft.motivation && textField('motivationText', 'Mensagem de incentivo')}
          <button className="btn primary" disabled={busy}>
            <Check size={16} />
            Salvar perfil
          </button>
        </form>
      )}
      {tab === 'plano' && (
        <>
          <form className="panel" onSubmit={save}>
            <div className="panel-title">
              <CalendarDays />
              <h2>Planejamento de estudos</h2>
            </div>
            <div className="form-grid">
              {textField('startDate', 'Primeiro dia da revisão', 'date')}
              {textField('examDate', 'Data da prova', 'date')}
              {textField('dailyGoal', 'Meta diária (minutos)', 'number', true, 1, 1440)}
              {textField('focusMinutes', 'Foco padrão (minutos)', 'number', true, 1, 720)}
              {textField('breakMinutes', 'Descanso padrão (minutos)', 'number', true, 0, 180)}
            </div>
            <button className="btn primary" disabled={busy}>
              <Check size={16} />
              Salvar planejamento
            </button>
          </form>
          <div className="panel action-links">
            <a href="#/revisao">
              <BookOpen />
              Editar e reorganizar conteúdos
              <ChevronRight />
            </a>
            <a href="#/materiais">
              <FileStack />
              Gerenciar materiais em PDF
              <ChevronRight />
            </a>
          </div>
        </>
      )}
      {tab === 'aparencia' && (
        <div className="panel">
          <div className="panel-title">
            <Sun />
            <h2>Aparência e acessibilidade</h2>
          </div>
          <label className="field">
            Tema
            <select
              value={s.theme}
              onChange={(e) =>
                void run(
                  () => put('settings', 'settings', { theme: e.target.value }),
                  'Tema atualizado.',
                )
              }
            >
              <option value="auto">Automático (sistema)</option>
              <option value="light">Claro</option>
              <option value="dark">Escuro</option>
            </select>
          </label>
          <label className="field">
            Tamanho do texto
            <select
              value={s.textSize || 100}
              onChange={(e) =>
                void run(
                  () => put('settings', 'settings', { textSize: Number(e.target.value) }),
                  'Tamanho do texto atualizado.',
                )
              }
            >
              <option value="100">Padrão</option>
              <option value="115">Maior</option>
              <option value="130">Ampliado</option>
            </select>
          </label>
          <label className="check-field">
            <input
              type="checkbox"
              checked={!!s.reducedMotion}
              onChange={(e) =>
                void run(
                  () => put('settings', 'settings', { reducedMotion: e.target.checked }),
                  'Preferência salva.',
                )
              }
            />
            Reduzir animações
          </label>
        </div>
      )}
      {tab === 'dados' && (
        <>
          <div className="panel">
            <div className="panel-title">
              <Database />
              <h2>Armazenamento neste dispositivo</h2>
            </div>
            <dl className="data-list">
              <div>
                <dt>Arquivos PDF locais</dt>
                <dd>
                  {assets.length} · {byteSize(size)}
                </dd>
              </div>
              <div>
                <dt>Espaços de PDF preenchidos</dt>
                <dd>{docs.filter((r) => r.assetId || r.url).length} de 51</dd>
              </div>
              <div>
                <dt>Espaço utilizado (estimativa)</dt>
                <dd>{storage.usage !== undefined ? byteSize(storage.usage) : 'Indisponível'}</dd>
              </div>
              <div>
                <dt>Último backup</dt>
                <dd>
                  {lastBackup ? new Date(lastBackup).toLocaleString('pt-BR') : 'Ainda sem exportação'}
                </dd>
              </div>
            </dl>
            <div className="action-links">
              <a href="#/backup">
                <ArchiveRestore />
                Transferência e backup
                <ChevronRight />
              </a>
              <a href="#/materiais">
                <FileStack />
                Gerenciar PDFs
                <ChevronRight />
              </a>
            </div>
            {navigator.storage?.persist && (
              <button
                className="btn"
                onClick={() =>
                  void run(async () => {
                    if (!(await navigator.storage.persist()))
                      throw Error('O navegador manteve a política padrão de armazenamento.')
                  }, 'Armazenamento persistente concedido pelo navegador.')
                }
              >
                <ShieldCheck size={16} />
                Solicitar armazenamento persistente
              </button>
            )}
          </div>
          <div className="panel">
            <details>
              <summary>Redefinir os dados deste aparelho</summary>
              <p>
                O planejamento voltará aos valores iniciais. Exporte um backup para guardar seus
                materiais e registros.
              </p>
              <button className="btn danger" onClick={() => setConfirmReset(true)}>
                Redefinir aplicativo
              </button>
            </details>
          </div>
        </>
      )}
      {tab === 'instalar' && (
        <>
          <Installation />
          <div className="panel">
            <div className="panel-title">
              <Laptop />
              <h2>Sobre o aplicativo</h2>
            </div>
            <dl className="data-list">
              <div>
                <dt>Versão</dt>
                <dd>1.0.0 · Banco de dados {DB_VERSION}</dd>
              </div>
              <div>
                <dt>Conexão</dt>
                <dd>{pwa.offline ? 'Offline' : 'Online'}</dd>
              </div>
              <div>
                <dt>Recursos offline</dt>
                <dd>{pwa.ready ? 'Disponíveis' : 'Aguardando preparação'}</dd>
              </div>
              <div>
                <dt>Atualização</dt>
                <dd>{pwa.updateAvailable ? 'Disponível' : 'Nenhuma identificada'}</dd>
              </div>
            </dl>
            <button className="btn" onClick={() => void checkForUpdate()}>
              <CloudDownload size={16} />
              Verificar atualização
            </button>
            {pwa.updateAvailable && (
              <button
                className="btn primary"
                onClick={applyUpdate}
                disabled={pwa.busy || saving === 'saving'}
              >
                Aplicar atualização
              </button>
            )}
            {pwa.error && <p role="alert">{pwa.error}</p>}
          </div>
          <a href="#/ajuda" className="btn">
            <CircleHelp size={17} />
            Guia de estudo
          </a>
        </>
      )}
      {msg && (
        <p className="notice" role="status">
          {msg}
        </p>
      )}
      {err && (
        <p className="notice error" role="alert">
          {err}
        </p>
      )}
      {confirmReset && (
        <div className="dialog-backdrop">
          <section
            className="panel dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar redefinição"
          >
            <h2>Redefinir este aparelho?</h2>
            <p>Para confirmar a substituição dos dados locais, digite REDEFINIR.</p>
            <label className="field">
              Confirmação
              <input autoFocus value={resetText} onChange={(e) => setResetText(e.target.value)} />
            </label>
            <div className="button-row">
              <button
                className="btn"
                onClick={() => {
                  setConfirmReset(false)
                  setResetText('')
                }}
              >
                Cancelar
              </button>
              <button
                className="btn danger"
                disabled={resetText !== 'REDEFINIR' || busy}
                onClick={() =>
                  void run(async () => {
                    await resetDB()
                    setConfirmReset(false)
                    location.hash = '/revisao'
                  }, 'Dados redefinidos.')
                }
              >
                Confirmar redefinição
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
