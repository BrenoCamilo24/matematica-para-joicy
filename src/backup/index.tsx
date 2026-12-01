import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Download, FileUp, History, Share2, ShieldCheck, Smartphone } from 'lucide-react'
import {
  getAllRows,
  getDevice,
  nameDevice,
  put,
  recoverPrevious,
  recoveryDate,
  useRows,
  type Row,
} from '../db'
import { withCriticalOperation } from '../pwa'
import { decode, encode, type Package } from './archive'
import { categories, modes, type Mode, type Category } from './schema'
import { applyPackage, preview, type Decision, type ImportOptions } from './merge'
import './backup.css'

const allCats = Object.keys(categories) as Category[]
const listMode = Object.keys(modes) as Mode[]
const units = (n: number) =>
  n < 1024 * 1024
    ? Math.ceil(n / 1024) + ' KiB'
    : (n / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MiB'
const date = (s: string) =>
  new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
function toggle<T>(items: T[], item: T) {
  return items.includes(item) ? items.filter((x) => x !== item) : [...items, item]
}
const modeText: Record<Mode, string> = {
  full: 'Guarda o planejamento, o histórico de estudo e os PDFs disponíveis neste dispositivo.',
  quick: 'Leva o estudo e a posição de leitura. Selecione os PDFs que deseja enviar junto.',
  materials: 'Leva os PDFs e a organização dos conteúdos. O progresso de quem recebe fica preservado.',
  custom: 'Escolha os cadernos, os dados de estudo e os materiais que deseja levar.',
}
function CategoryOptions({
  items,
  change,
  available = allCats,
}: {
  items: Category[]
  change: (v: Category[]) => void
  available?: Category[]
}) {
  return (
    <fieldset>
      <legend>Categorias</legend>
      <div className="backup-checks">
        {available.map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={items.includes(k)}
              onChange={() => change(toggle(items, k))}
            />
            {categories[k]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
function listDocs(rows: Row[]) {
  return rows.filter((r) => r.kind === 'document' && !r.deleted)
}
function assetIds(rows: Row[], selected: string[]) {
  return [
    ...new Set(
      listDocs(rows)
        .filter((r) => selected.includes(r.id) && r.assetId)
        .map((r) => r.assetId as string),
    ),
  ]
}
function Docs({
  rows,
  ids,
  change,
  previous,
  quick = false,
}: {
  rows: Row[]
  ids: string[]
  change: (ids: string[]) => void
  previous?: string[]
  quick?: boolean
}) {
  const docs = listDocs(rows).filter((r) => !quick || r.assetId)
  if (!docs.length) return <p>Nenhum PDF cadastrado nesta seleção.</p>
  const topics = new Map(rows.filter((r) => r.kind === 'topic').map((r) => [r.id, r.title]))
  return (
    <fieldset>
      <legend>{quick ? 'PDFs para incluir' : 'Documentos incluídos'}</legend>
      <div className="backup-checks">
        {docs.map((d) => (
          <label key={d.id}>
            <input
              type="checkbox"
              checked={ids.includes(d.id)}
              onChange={() => change(toggle(ids, d.id))}
            />
            <span>
              {topics.get(d.topicId) || d.topicId} · {d.title}
              {previous && d.assetId && !previous.includes(d.assetId) && (
                <small>Ausente no último pacote exportado</small>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
function displayValue(v: unknown): string {
  if (typeof v === 'string') return v.slice(0, 220)
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (v == null) return 'Sem valor'
  return JSON.stringify(v).slice(0, 220)
}
function conflictValue(row: Row, field: string) {
  if (field === 'interval')
    return (
      date(new Date(row.startedAt).toISOString()) + ' — ' + date(new Date(row.endedAt).toISOString())
    )
  if (field === 'versionId' && row.kind === 'document')
    return [row.title, row.assetId ? 'PDF ' + row.assetId.slice(6, 22) : row.url]
      .filter(Boolean)
      .join(' · ')
  return displayValue(row[field])
}
function download(file: File) {
  const link = document.createElement('a'),
    url = URL.createObjectURL(file)
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}
type Output = Awaited<ReturnType<typeof encode>>

export function Backup() {
  const active = useRows(),
    all = getAllRows(),
    device = getDevice()
  const [deviceName, setDeviceName] = useState(device.name)
  const [mode, setMode] = useState<Mode>('full'),
    [cats, setCats] = useState<Category[]>(allCats),
    [docs, setDocs] = useState<string[]>([])
  const [bundle, setBundle] = useState<Output | null>(null),
    [pkg, setPkg] = useState<Package | null>(null),
    [filename, setFilename] = useState('')
  const [opts, setOpts] = useState<ImportOptions>({ mode: 'merge', categories: allCats, assets: [] }),
    [decisions, setDecisions] = useState<Record<string, Decision>>({})
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const [recovery, setRecovery] = useState<string>(),
    [confirmRestore, setConfirmRestore] = useState(false)
  const lock = useRef(false),
    fileInput = useRef<HTMLInputElement>(null),
    logSent = useRef('')
  const history = active.filter((r) => r.kind === 'transfer').sort((a, b) => b.at.localeCompare(a.at))
  const lastExport = history.find((r) => r.direction === 'export')
  useEffect(() => {
    void recoveryDate()
      .then(setRecovery)
      .catch(() => {})
  }, [active])
  const result = useMemo(() => {
    if (!pkg) return null
    try {
      return { plan: preview(pkg, all, opts, decisions), error: '' }
    } catch (e) {
      return { plan: null, error: (e as Error).message }
    }
  }, [pkg, all, opts, decisions])
  async function task(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setProgress(0)
    setMessage('')
    try {
      await withCriticalOperation(fn)
    } catch (e) {
      setError((e as Error).message || 'A operação foi interrompida.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function prepare(selected: Mode) {
    const out = await encode(
      all,
      { mode: selected, categories: cats, assets: assetIds(all, docs), documents: docs },
      setProgress,
    )
    setBundle(out)
    setMessage('Arquivo preparado. Salve uma cópia nos Arquivos ou compartilhe com o outro dispositivo.')
  }
  async function record(out: Output) {
    if (logSent.current === out.manifest.packageId) return
    await put('transfer', crypto.randomUUID(), {
      direction: 'export',
      at: new Date().toISOString(),
      fileName: out.file.name,
      mode: out.manifest.mode,
      device: device.name,
      count: out.count,
      bytes: out.file.size,
      result: 'Arquivo gerado',
      packageId: out.manifest.packageId,
      assets: out.manifest.inventory
        .filter((i) => i.path.endsWith('.pdf'))
        .map((i) => 'asset:' + i.sha256),
    })
    logSent.current = out.manifest.packageId
  }
  function changeMode(v: Mode) {
    setMode(v)
    setBundle(null)
    setDocs(v === 'custom' ? listDocs(all).map((d) => d.id) : [])
  }
  async function pick(file?: File) {
    if (!file) return
    setPkg(null)
    setFilename(file.name)
    setDecisions({})
    setConfirmRestore(false)
    const loaded = await decode(file, setProgress)
    setOpts({
      mode: 'merge',
      categories: loaded.manifest.categories,
      assets: loaded.rows.filter((r) => r.kind === 'asset').map((r) => r.id),
      documents: listDocs(loaded.rows).map((r) => r.id),
    })
    setPkg(loaded)
  }
  const plan = result?.plan
  function changeOpts(next: Partial<ImportOptions>) {
    setOpts({ ...opts, ...next })
    setDecisions({})
    setConfirmRestore(false)
  }
  return (
    <article className="backup-page">
      <header>
        <div className="backup-titleicon">
          <Archive size={26} />
        </div>
        <h1>Backup e transferência</h1>
        <p>Leve seus materiais e seu histórico de estudo entre o iPad e o iPhone.</p>
      </header>
      <section className="backup-card">
        <h2>
          <Smartphone /> Este dispositivo
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void task(async () => {
              await nameDevice(deviceName)
              setMessage('Nome do dispositivo salvo.')
            })
          }}
        >
          <label>
            Nome do dispositivo
            <input
              maxLength={80}
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
          </label>
          <button disabled={busy}>Salvar nome</button>
        </form>
      </section>
      <section className="backup-card">
        <h2>
          <Download /> Exportar
        </h2>
        <label>
          Tipo de exportação
          <select value={mode} onChange={(e) => changeMode(e.target.value as Mode)}>
            {listMode.map((k) => (
              <option key={k} value={k}>
                {modes[k]}
              </option>
            ))}
          </select>
        </label>
        <p>{modeText[mode]}</p>
        {mode === 'custom' && (
          <CategoryOptions
            items={cats}
            change={(v) => {
              setCats(v)
              setBundle(null)
            }}
          />
        )}
        {(mode === 'quick' || (mode === 'custom' && cats.includes('materials'))) && (
          <Docs
            rows={all}
            ids={docs}
            quick={mode === 'quick'}
            change={(v) => {
              setDocs(v)
              setBundle(null)
            }}
            previous={lastExport?.assets}
          />
        )}
        <button
          className="backup-primary"
          disabled={busy}
          onClick={() => void task(() => prepare(mode))}
        >
          Preparar arquivo
        </button>
        {bundle && (
          <div className="backup-file">
            <span>
              {bundle.file.name}
              <small>
                {units(bundle.file.size)} · {modes[bundle.manifest.mode]}
              </small>
            </span>
            <div className="backup-actions">
              <button
                onClick={() =>
                  void task(async () => {
                    download(bundle.file)
                    await record(bundle)
                  })
                }
                disabled={busy}
              >
                <Download size={17} /> Baixar backup
              </button>
              {typeof navigator.canShare === 'function' &&
                navigator.canShare({ files: [bundle.file] }) && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void task(async () => {
                        await navigator.share({ files: [bundle.file] })
                        await record(bundle)
                      })
                    }
                  >
                    <Share2 size={17} /> Compartilhar
                  </button>
                )}
            </div>
          </div>
        )}
        <p className="backup-small">
          Os backups guardam dados pessoais sem criptografia. Salve o arquivo em um local privado.
        </p>
      </section>
      <section className="backup-card">
        <h2>
          <FileUp /> Importar
        </h2>
        <p>Abra um arquivo .mathbackup para conferir seu conteúdo.</p>
        <input
          aria-label="Arquivo de backup"
          type="file"
          accept=".mathbackup,.zip,application/zip,application/octet-stream"
          ref={fileInput}
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            void task(() => pick(f))
          }}
        />
        <button disabled={busy} onClick={() => fileInput.current?.click()}>
          Escolher arquivo
        </button>
        {pkg && (
          <div className="backup-preview">
            <h3>Prévia da importação</h3>
            <p>
              {filename} · {units(pkg.bytes)}
              <br />
              {modes[pkg.manifest.mode]} · Formato {pkg.manifest.version} · Aplicativo{' '}
              {pkg.manifest.appVersion}
              <br />
              Origem: {pkg.manifest.device.name} · {date(pkg.manifest.exportedAt)}
            </p>
            <p>{pkg.manifest.categories.map((c) => categories[c]).join(' · ')}</p>
            <label>
              Como importar
              <select
                value={opts.mode}
                onChange={(e) => changeOpts({ mode: e.target.value as ImportOptions['mode'] })}
              >
                <option value="merge">Mesclar dados</option>
                <option value="select">Importar seleção</option>
                {pkg.manifest.mode === 'full' && (
                  <option value="restore">Restaurar backup completo</option>
                )}
              </select>
            </label>
            {opts.mode === 'select' && (
              <>
                <CategoryOptions
                  items={opts.categories}
                  change={(v) => changeOpts({ categories: v })}
                  available={pkg.manifest.categories}
                />
                {opts.categories.includes('materials') && (
                  <Docs
                    rows={pkg.rows}
                    ids={opts.documents || []}
                    change={(v) => changeOpts({ documents: v, assets: assetIds(pkg.rows, v) })}
                  />
                )}
              </>
            )}
            {result?.error && <p role="alert">{result.error}</p>}
            {plan && (
              <>
                <dl>
                  {Object.entries({
                    'Novos registros': plan.added,
                    Atualizações: plan.updated,
                    'PDFs novos': plan.pdfNew,
                    'PDFs duplicados': plan.pdfSame,
                    'PDFs ausentes': plan.missing.length,
                    Questões: plan.questions,
                    Tentativas: plan.attempts,
                    Sessões: plan.sessions,
                    Conflitos: plan.conflicts.length,
                    'Espaço estimado com recuperação': units(plan.estimated),
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                {!!plan.missing.length && (
                  <p>
                    Há materiais sem cópia local. Inclua esses PDFs em outra transferência ou importe o
                    arquivo pela tela do conteúdo. Links cadastrados continuam disponíveis.
                  </p>
                )}
                {plan.conflicts.map((c) => (
                  <fieldset key={c.key}>
                    <legend>
                      {c.overlap
                        ? 'Sessões com horários sobrepostos'
                        : (c.local.title || c.local.id) + ' · ' + c.field}
                    </legend>
                    <p>
                      Local · {date(c.local.updatedAt)} · {c.local.origin}
                      <br />
                      {conflictValue(c.local, c.field)}
                    </p>
                    <p>
                      Recebido · {date(c.incoming.updatedAt)} · {c.incoming.origin}
                      <br />
                      {conflictValue(c.incoming, c.field)}
                    </p>
                    <label>
                      Escolha a versão
                      <select
                        value={decisions[c.key] || ''}
                        onChange={(e) =>
                          setDecisions({ ...decisions, [c.key]: e.target.value as Decision })
                        }
                      >
                        <option value="">Selecionar</option>
                        <option value="local">Manter local</option>
                        <option value="incoming">Usar recebida</option>
                        {c.allowBoth && <option value="both">Preservar ambas</option>}
                      </select>
                    </label>
                    {c.overlap && <small>Minutos de foco que coincidem contam uma única vez.</small>}
                  </fieldset>
                ))}
              </>
            )}
            {opts.mode === 'restore' && (
              <fieldset>
                <legend>Substituição dos dados locais</legend>
                <p>
                  Guarde uma cópia atual antes de restaurar. A sessão de foco recebida será encerrada no
                  horário da exportação.
                </p>
                <button onClick={() => void task(() => prepare('full'))} disabled={busy}>
                  Preparar cópia de segurança
                </button>
                <label className="backup-check">
                  <input
                    type="checkbox"
                    checked={confirmRestore}
                    onChange={(e) => setConfirmRestore(e.target.checked)}
                  />
                  Confirmo a substituição dos dados deste dispositivo.
                </label>
              </fieldset>
            )}
            <div className="backup-actions">
              <button
                className="backup-primary"
                disabled={
                  busy ||
                  !plan ||
                  plan.conflicts.some((c) => !decisions[c.key]) ||
                  (opts.mode === 'restore' && !confirmRestore)
                }
                onClick={() =>
                  void task(async () => {
                    await applyPackage(pkg, opts, decisions, filename)
                    setPkg(null)
                    setMessage(
                      'Importação concluída. A versão anterior está disponível em Recuperação local.',
                    )
                  })
                }
              >
                Confirmar importação
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setPkg(null)
                  setError('')
                  setMessage('')
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
      {busy && <p role="status">Processando arquivo… {progress}%</p>}
      {message && (
        <p role="status" className="backup-feedback">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="backup-feedback">
          {error}
        </p>
      )}
      <section className="backup-card">
        <h2>
          <History /> Histórico
        </h2>
        {history.length ? (
          <ul>
            {history.slice(0, 50).map((r) => (
              <li key={r.id}>
                <strong>
                  {r.direction === 'import' ? 'Importação' : 'Exportação'} · {modes[r.mode as Mode]}
                </strong>
                <small>
                  {date(r.at)} · {r.device} · {units(r.bytes)} · {r.count} registros
                </small>
                <small>
                  {r.fileName} · {r.result}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p>Suas transferências aparecerão aqui após o primeiro backup.</p>
        )}
      </section>
      {recovery && (
        <section className="backup-card">
          <h2>
            <ShieldCheck /> Recuperação local
          </h2>
          <p>Versão anterior salva em {date(recovery)}.</p>
          <button
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Voltar à cópia local anterior? As alterações feitas desde essa cópia serão substituídas.',
                )
              )
                void task(async () => {
                  await recoverPrevious()
                  setPkg(null)
                  setMessage('A versão anterior foi recuperada.')
                })
            }}
          >
            Recuperar versão anterior
          </button>
        </section>
      )}
    </article>
  )
}
export default Backup
