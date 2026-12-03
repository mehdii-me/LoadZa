import { useCallback, useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'

import Scene from './Scene'
import JobForm from './JobForm'
import JobList from './JobList'
import { Detail, LeftBehind, Legend, Metrics } from './Panel'
import { getCatalog, getPlan } from './api'
import type { Catalog } from './api'
import {
  LanguageContext,
  displayName,
  initialLanguage,
  rememberLanguage,
  translate,
} from './i18n'
import type { Key, Lang } from './i18n'
import { SURFACE } from './palette'
import type { Plan, Stop } from './types'

const SAMPLE = `${import.meta.env.BASE_URL}sample-plan.json`

/** Milliseconds per placement when the loading animation runs. */
const STEP_MS = 90

type Tab = 'new' | 'jobs' | 'view'

export default function App() {
  const [lang, setLangState] = useState<Lang>(initialLanguage)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [offline, setOffline] = useState(false)
  const [tab, setTab] = useState<Tab>('view')

  const [plan, setPlan] = useState<Plan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [visible, setVisible] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)

  const t = useCallback(
    (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  )
  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    rememberLanguage(next)
    document.documentElement.lang = next
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const load = useCallback((next: Plan) => {
    setPlan(next)
    setVisible(next.placements.length)
    setSelected(null)
    setPlaying(false)
    setError(null)
    setTab('view')
  }, [])

  const openPlan = useCallback(
    (planId: string) => {
      getPlan(planId)
        .then((next) => {
          load(next)
          const url = new URL(window.location.href)
          url.searchParams.set('plan', planId)
          window.history.replaceState(null, '', url)
        })
        .catch((problem: Error) => setError(problem.message))
    },
    [load],
  )

  // Decide once, on load, whether there is a service to talk to. With one, the
  // page is a workbench; without one it is still a working demo of a bundled
  // plan, which is what makes a static host enough for a shareable link.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('plan')
    getCatalog()
      .then((data) => {
        setCatalog(data)
        if (requested) openPlan(requested)
        else setTab('new')
      })
      .catch(() => {
        setOffline(true)
        fetch(SAMPLE)
          .then((response) => response.json())
          .then(load)
          .catch(() => setError(translate(lang, 'view.nothing')))
      })
    // Runs once: re-probing the service because the language changed would be
    // absurd, so `lang` is deliberately not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, openPlan])

  const total = plan?.placements.length ?? 0

  useEffect(() => {
    if (!playing || total === 0) return
    const timer = window.setInterval(() => {
      setVisible((current) => {
        if (current >= total) {
          setPlaying(false)
          return current
        }
        return current + 1
      })
    }, STEP_MS)
    return () => window.clearInterval(timer)
  }, [playing, total])

  const stops = useMemo(() => {
    const byPlace = new Map<string, Stop>()
    for (const p of plan?.placements ?? []) {
      if (!byPlace.has(p.stop.place)) {
        byPlace.set(p.stop.place, p.stop)
      }
    }
    return [...byPlace.values()].sort(
      (a, b) => a.order - b.order || a.place.localeCompare(b.place),
    )
  }, [plan])
  const selectedPlacement = useMemo(
    () => plan?.placements.find((p) => p.item_uid === selected) ?? null,
    [plan, selected],
  )

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
    <div className={tab === 'view' ? 'app app-view' : 'app'}>
      {tab !== 'view' && (
        <header>
          <div className="title">
            <h1>{plan ? plan.job_id : 'LoadZa'}</h1>
            <p>
              {plan ? (
                <>
                  {displayName(lang, plan.vehicle.code, plan.vehicle.name)} ·{' '}
                  <code>{plan.algorithm}</code>
                </>
              ) : (
                t('app.subtitle')
              )}
            </p>
          </div>

          <nav className="tabs">
            <button
              className={tab === 'new' ? 'on' : ''}
              onClick={() => setTab('new')}
              disabled={offline}
              title={offline ? t('tab.needsService') : undefined}
            >
              {t('tab.new')}
            </button>
            <button
              className={tab === 'jobs' ? 'on' : ''}
              onClick={() => setTab('jobs')}
              disabled={offline}
              title={offline ? t('tab.needsService') : undefined}
            >
              {t('tab.jobs')}
            </button>
            <button
              onClick={() => setTab('view')}
              disabled={!plan}
            >
              {t('tab.plan')}
            </button>
          </nav>

          <div className="lang" role="group" aria-label="language">
            {(['en', 'tr'] as Lang[]).map((code) => (
              <button
                key={code}
                className={lang === code ? 'on' : ''}
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </header>
      )}

      {error && <p className="error banner">{error}</p>}

      {tab === 'new' && catalog && (
        <div className="scroller">
          <JobForm catalog={catalog} onSolved={openPlan} />
        </div>
      )}

      {tab === 'jobs' && (
        <div className="scroller">
          <JobList onOpen={openPlan} />
        </div>
      )}

      {tab === 'view' && !plan && (
        <div className="scroller">
          <p className="hint">{t('common.loading')}</p>
        </div>
      )}

      {tab === 'view' && plan && (
        <>
          <main className={panelOpen ? undefined : 'panel-collapsed'}>
            <div className="canvas-wrap">
              <Canvas
                camera={{ position: [10, 7, 9], fov: 42, near: 0.05, far: 400 }}
                style={{ background: SURFACE }}
                onPointerMissed={() => setSelected(null)}
              >
                <Scene
                  plan={plan}
                  visibleCount={visible}
                  selected={selected}
                  onSelect={setSelected}
                  transparent={false}
                  doorLabel={t('scene.doors')}
                />
              </Canvas>
              <button
                type="button"
                className="aside-toggle"
                onClick={() => setPanelOpen((open) => !open)}
                aria-expanded={panelOpen}
                aria-label={panelOpen ? t('view.hidePanel') : t('view.showPanel')}
                title={panelOpen ? t('view.hidePanel') : t('view.showPanel')}
              >
                <PanelToggleIcon open={panelOpen} />
              </button>
            </div>

            {panelOpen && (
              <aside>
                <Metrics plan={plan} />
                <Legend stops={stops} />
                <section className="panel-card">
                  <h2>{t('view.selection')}</h2>
                  <Detail placement={selectedPlacement} />
                </section>
                <LeftBehind unplaced={plan.unplaced} />
                {offline && (
                  <section className="mud-alert mud-alert-info">
                    <h2>{t('view.demoMode')}</h2>
                    <p className="hint">
                      {t('view.demoModeDetail', { cmd: 'uvicorn app.api:app' })}
                    </p>
                  </section>
                )}
              </aside>
            )}
          </main>

          <footer>
            <button
              className="mud-btn-primary"
              onClick={() => {
                // Replay has to rewind first, or "play" at the end does nothing.
                if (!playing && visible >= total) setVisible(0)
                setPlaying((p) => !p)
              }}
              disabled={total === 0}
            >
              <PlaybackIcon playing={playing} finished={visible >= total} />
              {playing
                ? t('view.pause')
                : visible >= total
                  ? t('view.replay')
                  : t('view.play')}
            </button>
            <input
              type="range"
              min={0}
              max={total}
              value={visible}
              onChange={(event) => {
                setPlaying(false)
                setVisible(Number(event.target.value))
              }}
              aria-label={t('view.step')}
            />
            <span className="counter">{t('view.loaded', { n: visible, total })}</span>
          </footer>
        </>
      )}
    </div>
    </LanguageContext.Provider>
  )
}

function PlaybackIcon({ playing, finished }: { playing: boolean; finished: boolean }) {
  if (playing) {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
      </svg>
    )
  }
  if (finished) {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" />
      </svg>
    )
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  )
}

function PanelToggleIcon({ open }: { open: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {open ? (
        <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
      ) : (
        <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
      )}
    </svg>
  )
}
