import { useT } from './i18n'
import { stopColour } from './palette'
import { checked, isValid, violationList } from './types'
import type { Placement, Plan, Stop, Unplaced } from './types'

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function toCm(mm: number): string {
  return String(Number((mm / 10).toFixed(1)))
}

function signedCm(mm: number): string {
  const cm = Number((mm / 10).toFixed(1))
  return `${cm > 0 ? '+' : ''}${cm}`
}

export function Verdict({ plan }: { plan: Plan }) {
  const { t } = useT()
  const metrics = plan.metrics
  if (!checked(metrics)) {
    return (
      <span className="badge badge-unknown" title={t('verdict.uncheckedHint')}>
        {t('verdict.unchecked')}
      </span>
    )
  }
  if (isValid(metrics)) {
    return <span className="badge badge-good">{t('verdict.clean')}</span>
  }
  return (
    <span className="badge badge-bad" title={violationList(metrics).join(', ')}>
      {violationList(metrics).join('  ')}
    </span>
  )
}

export function Metrics({ plan }: { plan: Plan }) {
  const { t } = useT()
  const m = plan.metrics
  const inner = plan.vehicle.inner_mm
  const volume = (inner.length * inner.width * inner.height) / 1e9
  if (!m) return null
  return (
    <dl className="metrics">
      <div className="metric-card">
        <dt>{t('metric.volume')}</dt>
        <dd>{pct(m.volume_utilization)}</dd>
        <div className="metric-bar">
          <span style={{ width: `${Math.min(100, m.volume_utilization * 100)}%` }} />
        </div>
        <small>{t('metric.ofVolume', { v: volume.toFixed(1) })}</small>
      </div>
      <div className="metric-card">
        <dt>{t('metric.payload')}</dt>
        <dd>{pct(m.weight_utilization)}</dd>
        <div className="metric-bar">
          <span style={{ width: `${Math.min(100, m.weight_utilization * 100)}%` }} />
        </div>
        <small>
          {t('metric.ofPayload', { t: (plan.vehicle.max_payload_g / 1e6).toFixed(1) })}
        </small>
      </div>
      <div className="metric-card">
        <dt>{t('metric.placed')}</dt>
        <dd>
          {m.placed}
          <span className="dim"> / {m.placed + m.unplaced}</span>
        </dd>
        <small>{t('metric.leftBehind', { n: m.unplaced })}</small>
      </div>
      <div className="metric-card">
        <dt>{t('metric.balance')}</dt>
        <dd>{signedCm(m.cog_longitudinal_mm)} cm</dd>
        <small>{t('metric.sideways', { n: signedCm(m.cog_lateral_mm) })}</small>
      </div>
    </dl>
  )
}

export function Legend({ stops }: { stops: Stop[] }) {
  const { t } = useT()
  if (stops.length < 2) return null
  return (
    <section className="panel-card">
      <div className="legend">
        {stops.map((stop) => (
          <span key={stop.place} className="mud-chip">
            <i style={{ background: stopColour(stop.order) }} />
            {t('common.stop', { n: stop.order, place: stop.place })}
          </span>
        ))}
      </div>
    </section>
  )
}

export function Detail({ placement }: { placement: Placement | null }) {
  const { t } = useT()
  if (!placement) {
    return <p className="hint empty-hint">{t('detail.prompt')}</p>
  }
  return (
    <table className="detail">
      <tbody>
        <tr>
          <th>{t('detail.reference')}</th>
          <td>
            <strong>{extractItemCode(placement.item_uid) ?? placement.item_uid}</strong>
          </td>
        </tr>
        <tr>
          <th>{t('detail.sku')}</th>
          <td>{placement.sku}</td>
        </tr>
        <tr>
          <th>{t('detail.order')}</th>
          <td>
            <span className="mud-chip mud-chip-subtle">#{placement.seq}</span>
          </td>
        </tr>
        <tr>
          <th>{t('detail.stop')}</th>
          <td>
            <span className="mud-chip">
              <i className="swatch" style={{ background: stopColour(placement.stop.order) }} />
              {placement.stop.place} (#{placement.stop.order})
            </span>
          </td>
        </tr>
        <tr>
          <th>{t('detail.size')}</th>
          <td>
            {toCm(placement.dims_mm.length)} × {toCm(placement.dims_mm.width)} ×{' '}
            {toCm(placement.dims_mm.height)} cm
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function extractItemCode(itemUid: string): string | null {
  const dash = itemUid.indexOf('-')
  return dash > 0 ? itemUid.slice(0, dash) : null
}

function unplacedTitle(item: Unplaced): string {
  return extractItemCode(item.item_uid) ?? item.sku
}

export function LeftBehind({ unplaced }: { unplaced: Unplaced[] }) {
  const { t } = useT()
  if (unplaced.length === 0) return null
  const sorted = [...unplaced].sort((a, b) => {
    const titleCmp = unplacedTitle(b).localeCompare(unplacedTitle(a), undefined, {
      sensitivity: 'base',
    })
    if (titleCmp !== 0) return titleCmp
    const skuCmp = b.sku.localeCompare(a.sku, undefined, { sensitivity: 'base' })
    if (skuCmp !== 0) return skuCmp
    return b.item_uid.localeCompare(a.item_uid, undefined, { sensitivity: 'base' })
  })
  return (
    <section className="mud-alert mud-alert-warning">
      <h2>{t('view.leftBehind')}</h2>
      <ul className="unplaced-list">
        {sorted.map((item) => (
          <li key={item.item_uid} className="unplaced-item">
            <div className="unplaced-row">
              <strong>{unplacedTitle(item)}</strong>
              <span className="unplaced-sku">{item.sku}</span>
            </div>
            {item.dims_mm && (
              <div className="unplaced-specs">
                <div>
                  {toCm(item.dims_mm.length)} × {toCm(item.dims_mm.width)} ×{' '}
                  {toCm(item.dims_mm.height)} cm
                </div>
                {item.stackable !== undefined && (
                  <div>{item.stackable ? 'Stackable' : 'Non-Stackable'}</div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
