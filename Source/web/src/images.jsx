import { tr } from '../locale.cjs'
import { useEffect, useState } from 'react'
import {
  Circle,
  Square,
  Diamond,
  Triangle,
  Check as Tick,
  Flag,
  Flame,
  Snowflake,
  Zap,
  Shield,
  Leaf,
  Wind,
  Swords,
  Moon,
  Sparkles,
  HeartPulse,
  Waves,
  Sun,
  Mountain,
  Flower2,
  Tornado,
  UserRound,
  Crown,
  Gem,
  Skull,
  FlaskConical,
  KeyRound,
  ScrollText,
  BookOpen,
  MapPin,
  Star,
  CircleDollarSign,
  Footprints,
  PawPrint,
  Package,
  Dices,
  Plus,
  Check,
  Link2,
  Link2Off,
  ImagePlus,
  Archive,
  ArchiveRestore,
  RefreshCw,
  Trash2,
  FileDown,
  FolderOpen,
  Images,
} from 'lucide-react'
import { Modal, Pop, Footer } from './panels'
import { tones } from './seed'
import './images.css'

// 36 枚预制图标。只记录英文身份与可选色号。保留旧版 15 个示例的默认色。
export const catalog = [
  ['Circle', Circle, 'iconCircle', '#88accf'],
  ['Square', Square, 'iconSquare', '#82b9a8'],
  ['Diamond', Diamond, 'iconDiamond', '#aba1d4'],
  ['Triangle', Triangle, 'iconTriangle', '#d9b173'],
  ['Check', Tick, 'iconCheck', '#78b596'],
  ['Flag', Flag, 'iconFlag', '#d88989'],
  ['Flame', Flame, 'iconFlame', '#f49a72'],
  ['Snowflake', Snowflake, 'iconSnowflake', '#8ed5ff'],
  ['Zap', Zap, 'iconZap', '#f8cd77'],
  ['Leaf', Leaf, 'iconLeaf', '#6dd3a0'],
  ['Wind', Wind, 'iconWind', '#75cfd7'],
  ['Waves', Waves, 'iconWaves', '#79b3ff'],
  ['Sun', Sun, 'iconSun', '#edc879'],
  ['Moon', Moon, 'iconMoon', '#b39bf4'],
  ['Sparkles', Sparkles, 'iconSparkles', '#eb9bd2'],
  ['Mountain', Mountain, 'iconMountain', '#c5aa90'],
  ['Flower2', Flower2, 'iconFlower2', '#9ec87e'],
  ['Tornado', Tornado, 'iconTornado', '#8ec6d4'],
  ['UserRound', UserRound, 'iconUserRound', '#9abae5'],
  ['Crown', Crown, 'iconCrown', '#e4bb78'],
  ['Swords', Swords, 'iconSwords', '#b8c3d6'],
  ['Shield', Shield, 'iconShield', '#8eacf2'],
  ['HeartPulse', HeartPulse, 'iconHeartPulse', '#ef929d'],
  ['Skull', Skull, 'iconSkull', '#c8bacc'],
  ['FlaskConical', FlaskConical, 'iconFlaskConical', '#8bcfa6'],
  ['Gem', Gem, 'iconGem', '#88b5ed'],
  ['KeyRound', KeyRound, 'iconKeyRound', '#d9bc8a'],
  ['Package', Package, 'iconPackage', '#dba47a'],
  ['CircleDollarSign', CircleDollarSign, 'iconCircleDollarSign', '#dfc881'],
  ['Star', Star, 'iconStar', '#edc682'],
  ['ScrollText', ScrollText, 'iconScrollText', '#cdb291'],
  ['BookOpen', BookOpen, 'iconBookOpen', '#96b9e2'],
  ['MapPin', MapPin, 'iconMapPin', '#d6939b'],
  ['Footprints', Footprints, 'iconFootprints', '#a4bed4'],
  ['PawPrint', PawPrint, 'iconPawPrint', '#d6aeb9'],
  ['Dices', Dices, 'iconDices', '#b8a6e4'],
]
export function SymbolButton({ mark, open, iconNotes }) {
  const item = catalog.find((x) => x[0] === mark?.name)
  const Icon = item?.[1] || Plus
  const color = tones[mark?.color] || item?.[3]
  return (
    <button
      type="button"
      className={'emblem symbolbtn ' + (!color ? 'vacant' : '')}
      title={
        item
          ? tr('changeIcon') + tr(item[2]) + (iconNotes?.[item[0]] ? ' · ' + iconNotes[item[0]] : '')
          : tr('addIcon')
      }
      style={color ? { color, backgroundColor: color + '14', borderColor: color + '36' } : undefined}
      onClick={(e) => {
        e.stopPropagation()
        open(e)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <Icon />
    </button>
  )
}
export function SymbolPicker({ pos, mark, save, close, iconNotes, editNotes, toneOnly }) {
  const [name, pick] = useState(mark?.name || '')
  const [tone, set] = useState(mark?.color ?? -1)
  const current = catalog.find((a) => a[0] === name)
  return (
    <Pop pos={pos} wide={314}>
      <div className="split poptitle">
        <b>{tr(toneOnly ? 'tintIcon' : 'presetIcons')}</b>
        <span className="muted">
          {current ? tr(current[2]) : tr('chooseIcon')}
          {tr('iconCount')}
        </span>
      </div>
      {!toneOnly && (
        <div className="pickergrid">
          {catalog.map(([id, Icon, label, color]) => (
            <button
              key={id}
              title={tr(label) + (iconNotes?.[id] ? ' · ' + iconNotes[id] : '')}
              className={name === id ? 'chosen' : ''}
              style={{ color: tones[tone] || color }}
              onClick={() => pick(id)}
            >
              <Icon style={{ color: tones[tone] || color }} />
            </button>
          ))}
        </div>
      )}
      <div className="split iconLegend">
        <span className="cut">{iconNotes?.[name] || tr('noNote')}</span>
        <button className="blue" onClick={editNotes}>
          {tr('iconNotes')}
        </button>
      </div>
      <div className="line" />
      <div className="split poptitle">
        <span>{tr('iconColor')}</span>
        <button className={'minor ' + (tone === -1 ? 'blue' : '')} onClick={() => set(-1)}>
          {tr('defaultColor')}
        </button>
      </div>
      <div className="tonegrid">
        {tones.map((color, i) => (
          <button
            key={color}
            title={tr('swatch') + (i + 1)}
            aria-pressed={i === tone}
            onClick={() => set(i)}
            style={{ backgroundColor: color }}
          >
            {i === tone && <Check />}
          </button>
        ))}
      </div>
      <Footer
        extra={
          <button className="minor" disabled={!mark} onClick={() => save(null)}>
            {tr('remove')}
          </button>
        }
        close={close}
        disabled={!name}
        ok={tr('apply')}
        submit={() => save({ name, color: tone })}
      />
    </Pop>
  )
}
export async function request(op, arg) {
  const reply = await window.studio.resource(op, arg)
  if (!reply.ok) throw Error(reply.error)
  return reply.value
}
function format(n) {
  if (n == null) return '—'
  if (n < 1024) return n + ' B'
  return n < 1024 * 1024 ? (n / 1024).toFixed(1) + ' KiB' : (n / 1048576).toFixed(2) + ' MiB'
}
function usePhoto(ref, large = false, tick = 0) {
  const [value, set] = useState(null)
  useEffect(() => {
    if (!ref?.key) return
    let live = true
    const refresh = () =>
      request('preview', { key: ref.key, large })
        .then((data) => {
          if (live) set(data)
        })
        .catch((e) => {
          if (live) set({ error: e.message })
        })
    refresh()
    if (ref.mode === 'linked') window.addEventListener('refresh-linked', refresh)
    return () => {
      live = false
      window.removeEventListener('refresh-linked', refresh)
    }
  }, [ref?.key, large, tick])
  return value
}
export function PhotoCell({ value }) {
  const picture = usePhoto(value)
  if (!value)
    return (
      <span className="attach">
        <ImagePlus />
        {tr('pickImage')}
      </span>
    )
  const Packed = value.mode === 'packed'
  const Icon = picture?.error ? Link2Off : Packed ? Archive : Link2
  return (
    <span
      className={'thumb ' + (picture?.error ? 'missing' : '')}
      title={value.name + ' · ' + (picture?.error || (Packed ? tr('packed') : tr('linked')))}
    >
      {picture?.src && <img src={picture.src} alt={value.name} draggable={false} />}
      <span className="cut">{picture?.error ? tr('brokenLink') : value.name}</span>
      <Icon />
    </span>
  )
}
export function ResourceDialog({ only, photo, close, changed, notify, replace, embed }) {
  const [summary, set] = useState(null),
    [busy, wait] = useState(false),
    [err, warn] = useState(''),
    [tick, tock] = useState(0),
    [receipt, report] = useState(null)
  const picture = usePhoto(photo, true, tick)
  const linked = photo?.mode === 'linked'
  const refresh = () => {
    set(null)
    warn('')
    tock((t) => t + 1)
    window.dispatchEvent(new Event('refresh-linked'))
  }
  useEffect(() => {
    let live = true
    request('summary', { only })
      .then((s) => {
        if (live) set(s)
      })
      .catch((e) => {
        if (live) warn(e.message)
      })
    return () => {
      live = false
    }
  }, [tick, only])
  async function run(op) {
    if (busy) return
    wait(true)
    warn('')
    report(null)
    try {
      if (op === 'pick') {
        const next = await request('pick', { embed })
        if (next) {
          replace(next)
          close()
        }
      } else if (op === 'relink') {
        const result = await request(op)
        if (result) {
          await changed()
          refresh()
          report(tr('relinked', result.count, result.skipped))
        }
      } else {
        const result = await request('convert', { only, op, token: summary.token })
        if (!result) return
        await changed()
        const status = op === 'pack' ? tr('packSuccess') : tr('unpackSuccess') + result.folder
        if (photo) {
          close()
          notify(status)
        } else {
          report(status + tr('autoSuccess'))
          refresh()
        }
      }
    } catch (e) {
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  const missing = summary?.missing || []
  const pack = summary?.linked > 0 && !missing.length
  const allowUnpack = summary?.packed > 0
  const label = photo ? tr('details') : tr('resources')
  return (
    <Modal title={label} close={busy ? () => {} : close} wide>
      <div className="fields resbody">
        {photo ? (
          <>
            <div className="zoom">
              {picture?.src ? (
                <img src={picture.src} alt={photo.name} />
              ) : picture?.error ? (
                <div className="empty">
                  <Link2Off />
                  {picture.error}
                </div>
              ) : (
                tr('loading')
              )}
            </div>
            <div className="split">
              <b className="cut">{photo.name}</b>
              <span className={'mode ' + (linked ? '' : 'packed')}>
                {linked ? <Link2 /> : <Archive />}
                {linked ? tr('linked') : tr('packed')}
              </span>
            </div>
            <div className="details">
              {picture?.width && (
                <span>
                  {picture.width} × {picture.height}　{format(picture.size)}
                </span>
              )}
              {picture?.path && <div>{picture.path}</div>}
            </div>
          </>
        ) : (
          <>
            <div className="sumhead">
              <Images />
              <b>{tr('projectImages')}</b>
              <span className="grow" />
              <button className="minor" disabled={busy} onClick={refresh}>
                <RefreshCw />
                {tr('refresh')}
              </button>
            </div>
            <div className="stats">
              <div>
                <span>{tr('linked')}</span>
                <b>{summary?.linked ?? '…'}</b>
              </div>
              <div>
                <span>{tr('originals')}</span>
                <b>{summary?.packed ?? '…'}</b>
              </div>
              <div>
                <span>{tr('storage')}</span>
                <b>{format(summary?.embedded)}</b>
              </div>
            </div>
            <p className="muted">{tr('imageHint')}</p>
            {missing.length > 0 && (
              <div className="warning">
                {tr('fixLinks', missing.length)}
                <div>{missing.slice(0, 3).join('、')}</div>
              </div>
            )}
          </>
        )}
        <div className="resops">
          {(!photo || linked) && (
            <div>
              <span>
                <b>{tr('packEstimate', format(summary?.added))}</b>
                <small>{tr('dedup')}</small>
              </span>
              <button className="soft" disabled={busy || !pack} onClick={() => run('pack')}>
                <Archive />
                {photo ? tr('packOne') : tr('packAll')}
              </button>
            </div>
          )}
          {(!photo || !linked) && (
            <div>
              <span>
                <b>{tr('unpackEstimate', format(summary?.removed))}</b>
                <small>{tr('numberFiles')}</small>
              </span>
              <button className="soft" disabled={busy || !allowUnpack} onClick={() => run('unpack')}>
                <ArchiveRestore />
                {photo ? tr('unpackOne') : tr('unpackAll')}
              </button>
            </div>
          )}
        </div>
        {!photo && <p className="muted">{tr('linkHelp')}</p>}
        {err && (
          <div className="err">
            {err}{' '}
            <button className="minor" onClick={refresh}>
              {tr('recheck')}
            </button>
          </div>
        )}
        {receipt && <div className="receipt">{receipt}</div>}
      </div>
      <div className="foot">
        {photo ? (
          <>
            <button
              className="minor danger"
              disabled={busy}
              onClick={() => {
                replace('')
                close()
              }}
            >
              <Trash2 />
              {tr('removeLink')}
            </button>
            <div className="grow" />
            <button className="soft" disabled={busy} onClick={() => run('pick')}>
              <ImagePlus />
              {picture?.error ? tr('relink') : tr('replaceImage')}
            </button>
            <button className="primary" disabled={busy} onClick={close}>
              {tr('done')}
            </button>
          </>
        ) : (
          <>
            <button className="soft" disabled={busy || !summary?.linked} onClick={() => run('relink')}>
              {tr('batchRelink')}
            </button>
            <button className="primary" disabled={busy} onClick={close}>
              {tr('done')}
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
