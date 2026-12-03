// Liquid glass. Every glass surface gets a soft light that follows the pointer (--gx / --gy). The
// big welcome bubbles (.glass-lens) also bend what is behind them at their rounded edges, like a
// lens: a displacement map made for the bubble's exact size, applied to its backdrop. Only Chromium
// (Chrome, Edge and the desktop app) can filter a backdrop through SVG; elsewhere the bubbles keep
// the frosted look without the bend.

const GLASS = '.glass, .glass-lens, .btn, .chip, .tbtn, .rec, .hdr-nav button, .tabs button, .seg button, .setup-nav button, .hdr-dest'

/** Where the pointer is over a glass surface, for its highlight. */
function follow(e: PointerEvent) {
  const el = (e.target as Element | null)?.closest?.<HTMLElement>(GLASS)
  if (!el) return
  const r = el.getBoundingClientRect()
  el.style.setProperty('--gx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`)
  el.style.setProperty('--gy', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`)
}

/** A press squashes a control by a few pixels whatever its width (a wide bar must not shrink a lot). */
function press(e: PointerEvent) {
  const el = (e.target as Element | null)?.closest?.<HTMLElement>(GLASS)
  if (!el) return
  const w = el.offsetWidth || 1
  el.style.setProperty('--sx', Math.max(0.96, 1 - 8 / w).toFixed(4))
}

// ------------------------------------------------------------ the lens

const BEZEL = 16 // px of rounded edge that bends the light
const BEND = 14 // px the backdrop shifts at the very edge

const canLens = (() => {
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands
  const chromium = brands ? brands.some((b) => b.brand === 'Chromium') : /Chrome\//.test(navigator.userAgent)
  return chromium && CSS.supports('backdrop-filter', 'url(#a)') && !matchMedia('(prefers-reduced-transparency: reduce)').matches
})()

const NS = 'http://www.w3.org/2000/svg'
let defs: SVGDefsElement | null = null
const made = new Set<string>()

/** A displacement map for a w × h pill: red = sideways shift, green = up/down, grey = none. */
function lensMap(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const r = Math.min(h, w) / 2
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // nearest point on the pill's centre line, and how far in from the edge this pixel is
      const px = x + 0.5
      const py = y + 0.5
      const cx = Math.min(Math.max(px, r), w - r)
      const cy = Math.min(Math.max(py, r), h - r)
      const dx = px - cx
      const dy = py - cy
      const dist = Math.hypot(dx, dy)
      const inset = r - dist
      let ox = 0
      let oy = 0
      if (inset < BEZEL && dist > 0) {
        // strongest at the rim, fading to nothing a bezel in: the backdrop is pulled from outside
        const t = 1 - Math.max(inset, 0) / BEZEL
        const m = BEND * t * t
        ox = (dx / dist) * m
        oy = (dy / dist) * m
      }
      const i = (y * w + x) * 4
      img.data[i] = 128 + (ox / BEND) * 127
      img.data[i + 1] = 128 + (oy / BEND) * 127
      img.data[i + 2] = 128
      img.data[i + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  return c.toDataURL()
}

function lensFilter(w: number, h: number) {
  const id = `glass-lens-${w}x${h}`
  if (made.has(id)) return id
  if (!defs) {
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('width', '0')
    svg.setAttribute('height', '0')
    svg.style.position = 'absolute'
    defs = document.createElementNS(NS, 'defs')
    svg.append(defs)
    document.body.append(svg)
  }
  const f = document.createElementNS(NS, 'filter')
  f.id = id
  for (const [k, v] of Object.entries({ x: '0', y: '0', width: `${w}`, height: `${h}`, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }))
    f.setAttribute(k, v)
  const map = document.createElementNS(NS, 'feImage')
  for (const [k, v] of Object.entries({ x: '0', y: '0', width: `${w}`, height: `${h}`, preserveAspectRatio: 'none', result: 'map', href: lensMap(w, h) }))
    map.setAttribute(k, v)
  const shift = document.createElementNS(NS, 'feDisplacementMap')
  for (const [k, v] of Object.entries({ in: 'SourceGraphic', in2: 'map', scale: `${BEND * 2}`, xChannelSelector: 'R', yChannelSelector: 'G' }))
    shift.setAttribute(k, v)
  f.append(map, shift)
  defs.append(f)
  made.add(id)
  return id
}

// Bubbles get a filter for their size; sizes no bubble has any more (the window was resized) go.
function prune() {
  if (!defs || made.size < 12) return
  const used = new Set([...document.querySelectorAll<HTMLElement>('.has-lens')].map((el) => el.dataset.lens))
  for (const id of made)
    if (!used.has(id)) {
      defs.querySelector(`#${id}`)?.remove()
      made.delete(id)
    }
}

const sized = new ResizeObserver((entries) => {
  for (const e of entries) {
    const el = e.target as HTMLElement
    const w = Math.round(el.offsetWidth)
    const h = Math.round(el.offsetHeight)
    if (w < 8 || h < 8) continue
    const id = lensFilter(w, h)
    el.dataset.lens = id
    el.style.setProperty('--glass-lens', `url(#${id})`)
    el.classList.add('has-lens')
  }
  prune()
})

/** Give the .glass-lens bubbles inside `root` their lens while they are on screen. Returns the undo. */
export function watchLenses(root: HTMLElement | null) {
  if (!canLens || !root) return () => {}
  const els = [...root.querySelectorAll<HTMLElement>('.glass-lens')]
  els.forEach((el) => sized.observe(el))
  return () => els.forEach((el) => sized.unobserve(el))
}

export function startGlass() {
  document.addEventListener('pointermove', follow, { passive: true })
  document.addEventListener('pointerdown', press, { passive: true, capture: true })
}
