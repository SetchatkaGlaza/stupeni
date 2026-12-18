'use client'
// Тема оформления: светлая, тёмная или как в системе. Выбор хранится в localStorage,
// атрибут data-theme ставит встроенный скрипт в <head> ещё до отрисовки, поэтому нет вспышки.
import { useEffect, useState } from 'react'
import { Icon } from './icons'

export type ThemePref = 'light' | 'dark' | 'system'
const KEY = 'stupeni:theme'
const EVT = 'stupeni:theme'

/** Скрипт для <head>: выполняется до первой отрисовки. */
export const themeScript = `(function(){try{var p=localStorage.getItem('${KEY}')||'system';var d=p==='dark'||(p!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.dataset.themePref=p}catch(e){}})()`

const sysDark = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
const readPref = (): ThemePref => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function apply(pref: ThemePref, animate = true) {
  const r = document.documentElement
  const dark = pref === 'dark' || (pref === 'system' && sysDark())
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (animate && !reduce) {
    r.classList.add('theme-anim')
    window.setTimeout(() => r.classList.remove('theme-anim'), 350)
  }
  r.dataset.theme = dark ? 'dark' : 'light'
  r.dataset.themePref = pref
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {}
  apply(pref)
  window.dispatchEvent(new CustomEvent(EVT, { detail: pref }))
}

/** Текущая настройка и фактическая тема; обновляется при смене в любом месте и при смене темы системы. */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>('system')
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const sync = () => {
      setPref(readPref())
      setDark(document.documentElement.dataset.theme === 'dark')
    }
    sync()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onSys = () => {
      if (readPref() === 'system') apply('system')
      sync()
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        apply(readPref(), false)
        sync()
      }
    }
    mq.addEventListener('change', onSys)
    window.addEventListener(EVT, sync)
    window.addEventListener('storage', onStorage)
    return () => {
      mq.removeEventListener('change', onSys)
      window.removeEventListener(EVT, sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return { pref, dark }
}

/** Кнопка в шапке: переключает светлую и тёмную тему. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { dark } = useTheme()
  const label = dark ? 'Включить светлую тему' : 'Включить тёмную тему'
  return (
    <button type="button" className={`theme-btn ${className}`} onClick={() => setThemePref(dark ? 'light' : 'dark')} aria-label={label} title={label}>
      <Icon name="sun" className="t-sun" />
      <Icon name="moon" className="t-moon" />
    </button>
  )
}

const OPTIONS: { k: ThemePref; t: string; icon: string; cls: string }[] = [
  { k: 'light', t: 'Светлая', icon: 'sun', cls: 'tp-light' },
  { k: 'dark', t: 'Тёмная', icon: 'moon', cls: 'tp-dark' },
  { k: 'system', t: 'Как в системе', icon: 'monitor', cls: 'tp-sys' },
]

/** Выбор темы с превью (профиль, настройки). */
export function ThemePicker() {
  const { pref } = useTheme()
  return (
    <div className="theme-previews" role="group" aria-label="Тема оформления">
      {OPTIONS.map((o) => (
        <button key={o.k} type="button" className="theme-card" aria-pressed={pref === o.k} onClick={() => setThemePref(o.k)}>
          <div className={`tp ${o.cls}`} aria-hidden>
            <i className="s1" />
            <i className="s2" />
            <i className="s3" />
          </div>
          <span>
            <Icon name={o.icon} className="ico-sm" /> {o.t}
          </span>
        </button>
      ))}
    </div>
  )
}
