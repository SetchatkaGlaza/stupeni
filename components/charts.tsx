// Простые графики на SVG без библиотек: рендерятся на сервере, весят пару килобайт.
import { dateShort, num, rub } from '@/lib/format'

export function RevenueChart({ data }: { data: { day: string; sum: number; n: number }[] }) {
  const W = 760
  const H = 220
  const pad = { l: 44, r: 8, t: 10, b: 26 }
  const max = Math.max(1, ...data.map((d) => d.sum))
  // «красивый» верх шкалы: 1, 2 или 5 × 10^n
  const pow = 10 ** Math.floor(Math.log10(max))
  const top = [1, 2, 5, 10].map((k) => k * pow).find((v) => v >= max) ?? max
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const bw = iw / data.length
  const ticks = [0, 0.5, 1]
  const step = Math.ceil(data.length / 8)
  const short = (v: number) => (v >= 1000 ? `${num(Math.round(v / 1000))}к` : num(v))
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ height: 'auto' }} role="img" aria-label="Выручка по дням">
      {ticks.map((t) => {
        const y = pad.t + ih * (1 - t)
        return (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y} y2={y} />
            <text className="axis" x={pad.l - 8} y={y + 4} textAnchor="end">
              {short(top * t)}
            </text>
          </g>
        )
      })}
      {data.map((d, i) => {
        const h = (d.sum / top) * ih
        const x = pad.l + i * bw + bw * 0.18
        return (
          <g key={d.day}>
            <rect className="bar" x={x} y={pad.t + ih - h} width={bw * 0.64} height={Math.max(h, d.sum ? 2 : 0)} rx={3}>
              <title>{`${dateShort(d.day)}: ${rub(d.sum)}, ${d.n} опл.`}</title>
            </rect>
            {(i % step === 0 || (i === data.length - 1 && i % step > step / 2)) && (
              <text className="axis" x={x + bw * 0.32} y={H - 8} textAnchor="middle">
                {dateShort(d.day)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function Donut({ parts, size = 132 }: { parts: { label: string; value: number; color: string }[]; size?: number }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1
  const r = 15.9155 // длина окружности = 100
  let acc = 0
  return (
    <svg width={size} height={size} viewBox="0 0 42 42" role="img" aria-label="Структура выручки">
      <circle cx="21" cy="21" r={r} fill="none" stroke="var(--bg-2)" strokeWidth="6" />
      {parts.map((p) => {
        const v = (p.value / total) * 100
        const el = <circle key={p.label} cx="21" cy="21" r={r} fill="none" stroke={p.color} strokeWidth="6" strokeDasharray={`${v} ${100 - v}`} strokeDashoffset={25 - acc} />
        acc += v
        return el
      })}
    </svg>
  )
}
