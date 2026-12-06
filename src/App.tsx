import { Icon } from './components/Icon'
import { audio } from './engine/audio'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { watchLenses } from './glass'
import { describe, loadSaved, restoreDevices } from './engine/persist'
import { store, useStore, type AddTab } from './store'

// The control room and the phone page load on demand, so the first screen appears sooner.
const Shell = lazy(() => import('./components/Shell').then((m) => ({ default: m.Shell })))
const PhoneSender = lazy(() => import('./components/PhoneSender').then((m) => ({ default: m.PhoneSender })))

/** Where each kind of camera gets connected. */
const SOURCES: { tab: AddTab; icon: string; title: string; how: string }[] = [
  { tab: 'usb', icon: 'usb', title: 'Webcam or capture card', how: 'USB, HDMI or SDI capture, built-in cameras' },
  { tab: 'iphone', icon: 'phone', title: 'iPhone', how: 'Continuity Camera or Wi-Fi, records its own copy' },
  { tab: 'gopro', icon: 'cam', title: 'GoPro', how: 'Webcam mode over USB; record on the card via Bluetooth' },
  { tab: 'sony', icon: 'camera', title: 'Sony Alpha', how: 'USB streaming or HDMI; start recording via Bluetooth' },
  { tab: 'phone', icon: 'wifi', title: 'Android phone', how: 'Over Wi-Fi with a QR code' },
  { tab: 'mirrorless', icon: 'camera', title: 'Canon, Nikon, Fuji, Lumix or OM System', how: 'USB webcam mode or HDMI capture' },
  { tab: 'action', icon: 'cam', title: 'DJI, Insta360 or OBSBOT', how: 'Osmo Pocket and Action, Insta360 X and Link, AI-tracking webcams' },
  { tab: 'studio', icon: 'screen', title: 'Blackmagic, NDI or OBS', how: 'ATEM and DeckLink, NDI sources, OBS and vMix virtual cameras' },
  { tab: 'url', icon: 'network', title: 'IP or PTZ camera', how: 'MJPEG, MP4 or HLS address' },
  { tab: 'screen', icon: 'screen', title: 'Screen or app window', how: 'Share a screen, a window or a browser tab' },
]

/** Sound sources: every mic becomes its own channel and file. */
const SOUND: { tab: AddTab; icon: string; title: string; how: string }[] = [
  { tab: 'mic', icon: 'mic', title: 'Microphone or audio interface', how: 'USB mics, XLR through an interface, wireless lav receivers' },
  { tab: 'bluetooth', icon: 'bluetooth', title: 'Bluetooth headset or mic', how: 'Pair it with the computer first, then add it' },
]

function Welcome() {
  const open = (tab: AddTab) => {
    audio.ensure()
    store.set({ started: true, page: 'setup', setupSection: 'devices', addTab: tab })
  }
  const [saved] = useState(loadSaved)
  const [restoring, setRestoring] = useState(false)
  const hasDevices = !!saved && saved.cams.length + saved.mics.length > 0
  const main = useRef<HTMLElement>(null)
  useEffect(() => watchLenses(main.current), [hasDevices])
  // Fetch the control room while the person reads this screen, so it opens at once.
  useEffect(() => {
    const t = setTimeout(() => void import('./components/Shell'), 1200)
    return () => clearTimeout(t)
  }, [])
  const restore = async () => {
    if (!saved) return
    setRestoring(true)
    audio.ensure()
    await restoreDevices(saved)
    store.set({ started: true, page: 'live' })
  }
  return (
    <main className="welcome" ref={main}>
      {/* soft studio lights behind the glass */}
      <div className="welcome-lights" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="welcome-inner">
        <div className="hdr-brand">
          <span className="mark" aria-hidden>
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="hdr-name">Cortiva</span>
        </div>
        <h1>Record every camera at once, in sync.</h1>
        <p className="welcome-lead">
          Plug in or pair your cameras and microphones, set each one up from here, and press record. Every camera and every mic writes its own file with the same start
          timecode, ready for a multicam edit.
        </p>
        {hasDevices && (
          <div className="welcome-restore glass">
            <div>
              <b>Pick up where you left off</b>
              <small>
                {describe(saved!)} · {saved!.project.name}, next take {saved!.project.take}
              </small>
            </div>
            <button className="btn btn-primary" onClick={() => void restore()} disabled={restoring}>
              {restoring ? 'Reconnecting…' : 'Restore last setup'}
            </button>
          </div>
        )}
        <h2 className="welcome-h">{hasDevices ? 'Or start fresh — what are you connecting?' : 'What are you connecting?'}</h2>
        <ul className="welcome-src">
          {SOURCES.map((s) => (
            <li key={s.tab}>
              <button className="glass-lens" onClick={() => open(s.tab)}>
                <span className="welcome-ico" aria-hidden>
                  <Icon name={s.icon} size={18} />
                </span>
                <span className="welcome-txt">
                  <b>{s.title}</b>
                  <small>{s.how}</small>
                </span>
                <span className="welcome-go" aria-hidden>
                  <Icon name="chevron" size={14} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <h2 className="welcome-h">And for sound?</h2>
        <ul className="welcome-src">
          {SOUND.map((s) => (
            <li key={s.title}>
              <button className="glass-lens" onClick={() => open(s.tab)}>
                <span className="welcome-ico" aria-hidden>
                  <Icon name={s.icon} size={18} />
                </span>
                <span className="welcome-txt">
                  <b>{s.title}</b>
                  <small>{s.how}</small>
                </span>
                <span className="welcome-go" aria-hidden>
                  <Icon name="chevron" size={14} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        {import.meta.env.VITE_PREVIEW === '1' && (
          <p className="note">This browser preview can't reach cameras, microphones, Bluetooth or files. Open the full app to connect devices.</p>
        )}
      </div>
    </main>
  )
}

export function App() {
  const started = useStore((s) => s.started)
  const join = new URLSearchParams(location.search).get('join')
  return (
    <Suspense fallback={<div className="app-loading" aria-busy="true" />}>{join ? <PhoneSender room={join} /> : started ? <Shell /> : <Welcome />}</Suspense>
  )
}
