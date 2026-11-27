import { useEffect, useState, type ReactNode } from 'react'
import { E, fmtI, fmtV } from '../circuit/model'
import type { CStep } from '../data/circuit'
import { NET_INFO } from '../data/circuit'

/** re-render at a fixed rate so live values update without tying React to the frame loop */
export function useTick(ms = 120) {
  const [, set] = useState(0)
  useEffect(() => { const id = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(id) }, [ms])
}

const C = { wire: '#5d7ea8', ink: '#dce9fb', muted: '#8fa8c8' }
type Pt = [number, number]

function Wire({ pts, live = 0, color = '#7fb6e0', rev = false }: { pts: Pt[]; live?: number; color?: string; rev?: boolean }) {
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')
  return (
    <g>
      <path d={d} stroke={C.wire} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
      {live > 0 && <path d={d} stroke={color} strokeWidth={2.4} fill="none" strokeLinejoin="round" className={rev ? 'sch-flow rev' : 'sch-flow'} style={{ opacity: 0.35 + 0.65 * live, animationDuration: `${1.4 - live * 0.9}s`, filter: `drop-shadow(0 0 3px ${color})` }} />}
    </g>
  )
}
const Dot = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={2.4} fill={C.ink} />
const T = ({ x, y, children, a = 'middle', c = C.muted, s = 9.5, w = 500 }: { x: number; y: number; children: ReactNode; a?: 'start' | 'middle' | 'end'; c?: string; s?: number; w?: number }) => <text x={x} y={y} textAnchor={a} fill={c} fontSize={s} fontWeight={w} fontFamily="Geist, sans-serif">{children}</text>
const Val = ({ x, y, children, a = 'middle', c = '#7fb6e0' }: { x: number; y: number; children: ReactNode; a?: 'start' | 'middle' | 'end'; c?: string }) => <text x={x} y={y} textAnchor={a} fill={c} fontSize={9.5} fontWeight={600} fontFamily="'Geist Mono', monospace">{children}</text>

function Res({ x, y, v = false, label, val }: { x: number; y: number; v?: boolean; label?: string; val?: string }) {
  const z = 'l3 -5 l6 10 l6 -10 l6 10 l6 -10 l3 5'
  return (
    <g>
      <path d={v ? `M${x} ${y} ` + 'l-5 3 l10 6 l-10 6 l10 6 l-10 6 l5 3' : `M${x} ${y} ${z}`} stroke={C.ink} strokeWidth={1.5} fill="none" strokeLinejoin="round" />
      {label && <T x={v ? x + 10 : x + 15} y={v ? y + 12 : y - 9} a={v ? 'start' : 'middle'} c={C.ink}>{label}</T>}
      {val && <T x={v ? x + 10 : x + 15} y={v ? y + 23 : y + 17} a={v ? 'start' : 'middle'}>{val}</T>}
    </g>
  )
}
function Cap({ x, y, label, pol }: { x: number; y: number; label?: string; pol?: boolean }) {
  return (
    <g stroke={C.ink} strokeWidth={1.6}>
      <line x1={x - 8} y1={y} x2={x + 8} y2={y} />
      {pol ? <path d={`M${x - 8} ${y + 6} Q${x} ${y + 2} ${x + 8} ${y + 6}`} fill="none" /> : <line x1={x - 8} y1={y + 5} x2={x + 8} y2={y + 5} />}
      {label && <T x={x + 12} y={y + 6} a="start">{label}</T>}
    </g>
  )
}
const Gnd = ({ x, y }: { x: number; y: number }) => <g stroke={C.ink} strokeWidth={1.4}><line x1={x - 7} y1={y} x2={x + 7} y2={y} /><line x1={x - 4.5} y1={y + 3} x2={x + 4.5} y2={y + 3} /><line x1={x - 2} y1={y + 6} x2={x + 2} y2={y + 6} /></g>
/** diode pointing in direction of conventional current: 'r' right, 'd' down, 'u' up */
function Diode({ x, y, dir = 'r', glow = 0, color = '#ff5a3c', label, kind }: { x: number; y: number; dir?: 'r' | 'd' | 'u'; glow?: number; color?: string; label?: string; kind?: 'led' | 'pd' }) {
  const rot = dir === 'r' ? 0 : dir === 'd' ? 90 : -90
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path d="M-6 -6 L6 0 L-6 6 Z" fill={glow ? color : 'none'} fillOpacity={glow * 0.8} stroke={glow ? color : C.ink} strokeWidth={1.5} style={glow ? { filter: `drop-shadow(0 0 4px ${color})` } : undefined} />
      <line x1={6} y1={-6} x2={6} y2={6} stroke={glow ? color : C.ink} strokeWidth={1.6} />
      {kind === 'led' && <g stroke={glow ? '#ff4a7a' : C.muted} strokeWidth={1.2}><path d="M0 -9 l6 -6 m-3 0 h3 v3" fill="none" /><path d="M5 -7 l6 -6 m-3 0 h3 v3" fill="none" /></g>}
      {kind === 'pd' && <g stroke={C.muted} strokeWidth={1.2}><path d="M10 -15 l-6 6 m3 0 h-3 v-3" fill="none" /><path d="M15 -12 l-6 6 m3 0 h-3 v-3" fill="none" /></g>}
      {label && <g transform={`rotate(${-rot})`}><T x={0} y={dir === 'r' ? 18 : 3} a={dir === 'r' ? 'middle' : 'start'} c={C.ink}>{dir === 'r' ? label : ''}</T></g>}
    </g>
  )
}
function Coil({ x, y, v = true, label }: { x: number; y: number; v?: boolean; label?: string }) {
  const d = v ? `M${x} ${y} a5 5 0 0 1 0 10 a5 5 0 0 1 0 10 a5 5 0 0 1 0 10 a5 5 0 0 1 0 10` : `M${x} ${y} a5 5 0 0 1 10 0 a5 5 0 0 1 10 0 a5 5 0 0 1 10 0`
  return <g><path d={d} stroke={C.ink} strokeWidth={1.5} fill="none" />{label && <T x={v ? x - 9 : x + 15} y={v ? y + 24 : y - 9} a={v ? 'end' : 'middle'} c={C.ink}>{label}</T>}</g>
}
function Box({ x, y, w, h, label, sub }: { x: number; y: number; w: number; h: number; label: string; sub?: string }) {
  return <g><rect x={x} y={y} width={w} height={h} rx={2} fill="rgba(95,212,255,0.06)" stroke={C.ink} strokeWidth={1.3} /><T x={x + w / 2} y={y + h / 2 + (sub ? -2 : 3)} c={C.ink} w={600}>{label}</T>{sub && <T x={x + w / 2} y={y + h / 2 + 10}>{sub}</T>}</g>
}
function Npn({ x, y }: { x: number; y: number }) {
  return <g stroke={C.ink} strokeWidth={1.5} fill="none"><circle cx={x} cy={y} r={13} /><line x1={x - 5} y1={y - 8} x2={x - 5} y2={y + 8} /><line x1={x - 5} y1={y - 3} x2={x + 5} y2={y - 11} /><line x1={x - 5} y1={y + 3} x2={x + 5} y2={y + 11} /><path d={`M${x + 1} ${y + 10} l4 1 l-1 -4`} /></g>
}
function Nmos({ x, y }: { x: number; y: number }) {
  return <g stroke={C.ink} strokeWidth={1.5} fill="none"><circle cx={x} cy={y} r={14} /><line x1={x - 8} y1={y - 8} x2={x - 8} y2={y + 8} /><line x1={x - 4} y1={y - 9} x2={x - 4} y2={y - 4} /><line x1={x - 4} y1={y - 2} x2={x - 4} y2={y + 2} /><line x1={x - 4} y1={y + 4} x2={x - 4} y2={y + 9} /><path d={`M${x - 4} ${y - 7} H${x + 4} V${y - 14} M${x - 4} ${y + 7} H${x + 4} V${y + 14} M${x - 4} ${y} H${x + 4} V${y + 7}`} /><path d={`M${x - 3} ${y} l4 -2.5 v5 z`} fill={C.ink} /></g>
}
function OpAmp({ x, y }: { x: number; y: number }) {
  return <g><path d={`M${x} ${y - 22} L${x + 38} ${y} L${x} ${y + 22} Z`} fill="rgba(95,212,255,0.06)" stroke={C.ink} strokeWidth={1.5} /><T x={x + 6} y={y - 7} c={C.ink} s={11}>−</T><T x={x + 6} y={y + 13} c={C.ink} s={11}>+</T></g>
}
const Rail = ({ x, y, label, color = '#ff5a3c' }: { x: number; y: number; label: string; color?: string }) => <g><path d={`M${x - 8} ${y} h16`} stroke={color} strokeWidth={2} /><T x={x} y={y - 5} c={color} w={600}>{label}</T></g>

function Power() {
  const a12 = Math.min(1, E.i12 / 0.8), a5 = Math.min(1, E.i5 / 0.4), a3 = Math.min(1, E.i33 / 0.03)
  return (
    <svg viewBox="0 0 340 200" className="w-full">
      <Box x={4} y={44} w={36} h={30} label="J1" sub="12 V" />
      <Wire pts={[[40, 59], [56, 59]]} live={a12} color="#ff5a3c" />
      <rect x={56} y={53} width={22} height={12} rx={2} fill="none" stroke={C.ink} strokeWidth={1.4} /><T x={67} y={45} c={C.ink}>F1</T>
      <Wire pts={[[78, 59], [96, 59]]} live={a12} color="#ff5a3c" />
      <Diode x={102} y={59} glow={a12 > 0 ? 0.4 : 0} /><T x={102} y={80} c={C.ink}>D1</T>
      <Wire pts={[[108, 59], [150, 59]]} live={a12} color="#ff5a3c" />
      <Dot x={128} y={59} /><Wire pts={[[128, 59], [128, 90]]} /><Cap x={128} y={90} pol label="C1 470µ" /><Wire pts={[[128, 95], [128, 108]]} /><Gnd x={128} y={108} />
      <Box x={150} y={40} w={56} h={38} label="LM2596" sub="buck" />
      <Wire pts={[[206, 59], [222, 59]]} live={a5} color="#ff9f40" />
      <Coil x={222} y={59} v={false} label="L1 33µ" />
      <Wire pts={[[252, 59], [300, 59]]} live={a5} color="#ff9f40" />
      <Dot x={272} y={59} /><Wire pts={[[272, 59], [272, 90]]} /><Cap x={272} y={90} pol /><T x={262} y={98} a="end" c={C.ink}>C2</T><Wire pts={[[272, 95], [272, 108]]} /><Gnd x={272} y={108} />
      <Rail x={316} y={59} label="5 V" color="#ff9f40" />
      <Wire pts={[[140, 59], [140, 118], [188, 118], [188, 134]]} live={Math.min(1, E.iNano12 / 0.1)} color="#ff5a3c" />
      <T x={146} y={108} a="start" c="#ff5a3c">VIN 12 V</T>
      <Box x={160} y={134} w={56} h={32} label="Nano" sub="VIN → 3.3 V" />
      <Wire pts={[[160, 150], [112, 150]]} live={a3} color="#ffd23f" rev />
      <Coil x={82} y={150} v={false} label="L2 10µ" />
      <Wire pts={[[82, 150], [40, 150]]} live={a3} color="#ffd23f" rev />
      <Dot x={58} y={150} /><Wire pts={[[58, 150], [58, 168]]} /><Cap x={58} y={168} pol label="C3" /><Wire pts={[[58, 173], [58, 183]]} /><Gnd x={58} y={183} />
      <Rail x={24} y={150} label="3.3 A" color="#ffd23f" />
      <Val x={16} y={98} a="start">{fmtV(E.vin)}</Val><Val x={16} y={110} a="start">{fmtI(E.i12)}</Val>
      <Val x={128} y={36}>{fmtV(E.vbus)}</Val>
      <Val x={318} y={78} a="end" c="#ff9f40">{fmtV(E.v5)}</Val><Val x={318} y={90} a="end" c="#ff9f40">{fmtI(E.i5)}</Val>
      <Val x={136} y={128} c="#ffd23f">{fmtV(E.v33)}</Val><Val x={24} y={136} c="#ffd23f">{fmtV(E.v33a)}</Val>
    </svg>
  )
}

function ValveCell({ x, k, name, pin }: { x: number; k: 'vb' | 'va' | 'ping'; name: string; pin: string }) {
  const on = E[k], fly = E.fly[k]
  return (
    <g>
      <Wire pts={[[x, 30], [x, 48]]} live={on} color="#ff5a3c" />
      <Dot x={x} y={40} />
      <Coil x={x} y={48} label={name} />
      <Wire pts={[[x, 88], [x, 104]]} live={on} color="#ff3b6b" />
      {/* flyback diode beside the coil, cathode at 12 V */}
      <Wire pts={[[x, 40], [x + 22, 40], [x + 22, 56]]} live={fly} color="#ff3b6b" rev />
      <Diode x={x + 22} y={66} dir="u" glow={fly} color="#ff3b6b" />
      <Wire pts={[[x + 22, 72], [x + 22, 96], [x, 96]]} live={fly} color="#ff3b6b" rev />
      <Dot x={x} y={96} />
      <Nmos x={x + 4} y={118} />
      <Wire pts={[[x + 8, 132], [x + 8, 146]]} live={on} color="#ff3b6b" /><Gnd x={x + 8} y={146} />
      <Wire pts={[[x - 4, 118], [x - 26, 118]]} live={on ? 0.3 : 0} color="#c084fc" /><T x={x - 28} y={121} a="end" c="#c084fc">{pin}</T>
      <Val x={x + 4} y={170}>{on ? 'ON ' + fmtI(E.iCoil) : fly > 0 ? 'FLYBACK' : 'off'}</Val>
      <Val x={x + 4} y={182} c={C.muted}>{'Vd ' + (on ? '0.01 V' : fly > 0 ? (E.vbus + 0.4 * fly).toFixed(2) + ' V' : E.vbus.toFixed(1) + ' V')}</Val>
    </g>
  )
}
function Bus() {
  return (
    <svg viewBox="0 0 340 190" className="w-full">
      <Rail x={22} y={30} label="12 V" />
      <Wire pts={[[30, 30], [330, 30]]} live={Math.min(1, ((E.vb + E.va + E.ping) * E.iCoil) / 0.5)} color="#ff5a3c" />
      <ValveCell x={80} k="vb" name="V before" pin="D7" />
      <ValveCell x={180} k="va" name="V after" pin="D8" />
      <ValveCell x={280} k="ping" name="Ping" pin="D9" />
    </svg>
  )
}
function Valve() {
  const on = E.vb, fly = E.fly.vb
  return (
    <svg viewBox="0 0 340 200" className="w-full">
      <Rail x={150} y={18} label="12 V bus" />
      <Wire pts={[[150, 20], [150, 52]]} live={on} color="#ff5a3c" />
      <Dot x={150} y={40} />
      <Coil x={150} y={52} label="V before coil" />
      <Wire pts={[[150, 92], [150, 112]]} live={on} color="#ff3b6b" />
      <Wire pts={[[150, 40], [200, 40], [200, 58]]} live={fly} color="#ff3b6b" rev />
      <Diode x={200} y={70} dir="u" glow={fly} color="#ff3b6b" />
      <T x={212} y={73} a="start" c={C.ink}>D3 1N5819</T>
      <Wire pts={[[200, 76], [200, 104], [150, 104]]} live={fly} color="#ff3b6b" rev />
      <Dot x={150} y={104} />
      <Nmos x={154} y={128} />
      <T x={178} y={131} a="start" c={C.ink}>Q2 IRLZ44N</T>
      <Wire pts={[[158, 142], [158, 160]]} live={on} color="#ff3b6b" /><Gnd x={158} y={160} />
      <Wire pts={[[146, 128], [118, 128]]} live={on ? 0.35 : 0} color="#c084fc" />
      <Res x={88} y={128} label="R3" val="100 Ω" />
      <Wire pts={[[88, 128], [52, 128]]} live={on ? 0.35 : 0} color="#c084fc" />
      <Box x={14} y={114} w={38} h={28} label="D7" sub="Nano" />
      <Dot x={128} y={128} /><Wire pts={[[128, 128], [128, 140]]} /><Res x={128} y={140} v val="100 k" /><Wire pts={[[128, 170], [128, 176]]} /><Gnd x={128} y={176} />
      <Val x={30} y={30} a="start">{`Coil ${fmtI(on ? E.iCoil : fly * E.iCoil)}`}</Val>
      <Val x={30} y={44} a="start" c={fly > 0 ? '#ff3b6b' : C.muted}>{`Drain ${on ? '0.01 V' : (fly > 0 ? E.vbus + 0.4 * fly : E.vbus).toFixed(2) + ' V'}`}</Val>
      <Val x={30} y={58} a="start" c="#c084fc">{`Gate ${on ? E.v33.toFixed(2) : '0.00'} V`}</Val>
      {fly > 0 && <T x={250} y={110} c="#ff3b6b" w={600}>flyback loop</T>}
    </svg>
  )
}
function Led() {
  const on = E.led
  return (
    <svg viewBox="0 0 340 200" className="w-full">
      <Rail x={190} y={16} label="3.3 V" color="#ffd23f" />
      <Wire pts={[[190, 18], [190, 38]]} live={on} color="#ffd23f" />
      <Diode x={190} y={48} dir="d" glow={on} color="#ff3366" kind="led" />
      <T x={206} y={52} a="start" c={C.ink}>SFH 4550, 860 nm (in the cell)</T>
      <Wire pts={[[190, 54], [190, 70]]} live={on} color="#7fb6e0" />
      <Res x={190} y={70} v label="R1" val="68 Ω" />
      <Wire pts={[[190, 100], [190, 112]]} live={on} color="#7fb6e0" />
      <Npn x={184} y={126} />
      <T x={204} y={130} a="start" c={C.ink}>Q1 PN2222A</T>
      <Wire pts={[[189, 137], [189, 158]]} live={on} color="#7fb6e0" /><Gnd x={189} y={158} />
      <Wire pts={[[171, 126], [150, 126]]} live={on * 0.5} color="#7fb6e0" />
      <Res x={120} y={126} label="R2" val="1 kΩ" />
      <Wire pts={[[120, 126], [60, 126]]} live={on * 0.5} color="#7fb6e0" />
      <Box x={20} y={112} w={40} h={28} label="D6" sub="Nano" />
      <Val x={20} y={30} a="start">{`I(LED) ${fmtI(E.iLed)}`}</Val>
      <Val x={20} y={44} a="start" c={C.muted}>{`I(base) ${fmtI(E.iBase)}`}</Val>
      <Val x={20} y={58} a="start" c={C.muted}>{on ? 'LED ON: reading' : 'LED OFF: dark reading'}</Val>
      <T x={170} y={186} c={C.muted}>(3.3 − 1.45 − 0.1) V / 68 Ω ≈ 26 mA</T>
    </svg>
  )
}
function Tia() {
  return (
    <svg viewBox="0 0 340 200" className="w-full">
      <Rail x={40} y={150} label="VREF 1.65 V" color="#ffd23f" />
      <Wire pts={[[40, 152], [40, 120], [70, 120]]} />
      <Wire pts={[[60, 152], [150, 152], [150, 122], [170, 122]]} />
      <Diode x={70} y={100} dir="u" kind="pd" glow={E.led ? 0.5 : 0} color="#7fb6e0" />
      <T x={52} y={86} a="end" c={C.ink}>PD1</T>
      <Wire pts={[[70, 94], [70, 78], [170, 78]]} live={E.led} color="#7fb6e0" rev />
      <Wire pts={[[70, 106], [70, 120]]} />
      <Dot x={150} y={78} />
      <Wire pts={[[150, 78], [150, 36], [176, 36]]} />
      <Res x={176} y={36} label="Rf" val="2.2 kΩ" />
      <Wire pts={[[206, 36], [236, 36], [236, 100]]} />
      <Wire pts={[[150, 56], [186, 56]]} /><g stroke={C.ink} strokeWidth={1.6}><line x1={188} y1={50} x2={188} y2={62} /><line x1={193} y1={50} x2={193} y2={62} /></g><Wire pts={[[195, 56], [236, 56]]} /><T x={190} y={72} c={C.muted}>Cf C0G</T>
      <Wire pts={[[170, 78], [176, 78]]} live={E.led} color="#7fb6e0" rev />
      <OpAmp x={176} y={100} />
      <T x={196} y={133} c={C.ink}>MCP6072</T>
      <Dot x={236} y={100} />
      <Wire pts={[[214, 100], [280, 100]]} live={E.led * 0.6} color="#ffd23f" />
      <Box x={280} y={86} w={50} h={28} label="ADS1115" sub="A0" />
      <Val x={10} y={176} a="start">{`I(PD1) ${fmtI(E.ipd1)}  →  Vout ${fmtV(E.vt)}`}</Val>
      <Val x={10} y={190} a="start" c={C.muted}>{`I(PD2) ${fmtI(E.ipd2)}  →  Vout ${fmtV(E.vs)} (Rf 1 MΩ)`}</Val>
      <T x={10} y={18} a="start" c={C.muted}>Vout = VREF + I × Rf</T>
      <Val x={300} y={130} c="#ffd23f">{`${Math.round(E.vt / 0.000125)} ct`}</Val>
    </svg>
  )
}
function Wave({ x, y, w, bits, color }: { x: number; y: number; w: number; bits: (t: number) => number; color: string }) {
  const n = 40, d: string[] = []
  for (let i = 0; i <= n; i++) { const b = bits(i); const px = x + (i / n) * w, py = y - b * 12; d.push(`${i ? 'L' : 'M'}${px} ${py}`); if (i < n) { const b2 = bits(i + 1); d.push(`L${x + ((i + 1) / n) * w} ${py}`); if (b2 !== b) d.push(`L${x + ((i + 1) / n) * w} ${y - b2 * 12}`) } }
  return <path d={d.join(' ')} stroke={color} strokeWidth={1.4} fill="none" />
}
function I2c() {
  const t0 = Math.floor(E.t * 40)
  const scl = (i: number) => (E.i2c ? (t0 - 40 + i) % 2 : 1)
  const sda = (i: number) => (E.i2c ? (((t0 - 40 + i) * 7919) >> 3) % 2 : 1)
  return (
    <svg viewBox="0 0 340 200" className="w-full">
      <Box x={10} y={50} w={56} h={60} label="Nano" sub="SDA · SCL" />
      <Wire pts={[[66, 66], [300, 66]]} live={E.i2c * 0.7} color="#a7c97c" />
      <Wire pts={[[66, 94], [300, 94]]} live={E.i2c * 0.7} color="#a7c97c" />
      <T x={84} y={62} a="start" c={C.ink}>SDA</T><T x={84} y={90} a="start" c={C.ink}>SCL</T>
      <Dot x={110} y={66} /><Dot x={130} y={94} />
      <Wire pts={[[110, 66], [110, 44]]} /><Res x={110} y={14} v /><Wire pts={[[130, 94], [130, 44]]} /><Res x={130} y={14} v />
      <Rail x={120} y={12} label="" color="#ffd23f" /><T x={150} y={22} a="start">4.7 kΩ pull-ups to 3.3 V</T>
      {[[176, '0x48', 'optics'], [256, '0x49', 'pressure']].map(([x, a, s]) => (
        <g key={a as string}><Wire pts={[[(x as number) + 14, 66], [(x as number) + 14, 124]]} /><Wire pts={[[(x as number) + 36, 94], [(x as number) + 36, 124]]} /><Box x={x as number} y={124} w={72} h={34} label={`ADS1115 ${a}`} sub={s as string} /></g>
      ))}
      <Wave x={10} y={186} w={150} bits={scl} color="#a7c97c" /><T x={10} y={170} a="start" c="#a7c97c">SCL</T>
      <Wave x={170} y={186} w={150} bits={sda} color="#a7c97c" /><T x={170} y={170} a="start" c="#a7c97c">SDA</T>
    </svg>
  )
}
function Sense() {
  const vp = 0.5 + (4 * E.p1) / 100
  return (
    <svg viewBox="0 0 340 200" className="w-full">
      <Box x={8} y={20} w={52} h={30} label="P1" sub="0.5 to 4.5 V" />
      <Wire pts={[[60, 35], [80, 35]]} live={0.3} color="#93c5fd" />
      <Res x={80} y={35} label="10 k" />
      <Wire pts={[[110, 35], [150, 35], [230, 35]]} live={0.3} color="#93c5fd" />
      <Dot x={130} y={35} /><Wire pts={[[130, 35], [130, 48]]} /><Res x={130} y={48} v val="20 k" /><Wire pts={[[130, 78], [130, 84]]} /><Gnd x={130} y={84} />
      <Box x={230} y={20} w={60} h={30} label="ADS1115" sub="0x49 A0" />
      <Val x={70} y={64} a="start">{`${E.p1.toFixed(1)} psi → ${vp.toFixed(2)} V`}</Val>
      <Val x={170} y={64} a="start">{`→ ${((vp * 2) / 3).toFixed(2)} V`}</Val>
      <Box x={8} y={104} w={52} h={30} label="Flow" sub="Hall" />
      <Wire pts={[[60, 119], [230, 119]]} live={E.flowPulse} color="#93c5fd" />
      <T x={145} y={145} c={C.ink}>÷ 10 k / 20 k: 5 V pulses → 3.3 V</T>
      <Box x={230} y={104} w={60} h={30} label="D2" sub="interrupt" />
      <Wave x={90} y={113} w={110} bits={(i) => ((Math.floor(E.t * 9) + Math.floor(i / 5)) % 2)} color="#93c5fd" />
      <Box x={8} y={152} w={52} h={30} label="DS18B20" sub="one-wire" />
      <Wire pts={[[60, 167], [230, 167]]} live={E.ow} color="#93c5fd" />
      <Dot x={150} y={167} /><Wire pts={[[150, 167], [150, 150]]} /><T x={160} y={156} a="start">4.7 k to 3.3 V</T>
      <Box x={230} y={152} w={60} h={30} label="D4" />
    </svg>
  )
}
function Uln() {
  const rows: [string, string, number, string][] = [['Light bar', '5 V', E.bar > 0 ? 0.5 : 0, '#ff9f40'], ['UV LED (ISEF)', '5 V', E.uv, '#c084fc'], ['Pump (pitcher)', '12 V', E.pump, '#ff5a3c']]
  return (
    <svg viewBox="0 0 340 190" className="w-full">
      <Box x={220} y={20} w={70} h={150} label="ULN2803A" sub="8 × Darlington" />
      {rows.map(([n, v, on, col], i) => {
        const y = 45 + i * 50
        return (
          <g key={n}>
            <Rail x={20} y={y} label={v} color={col} />
            <Wire pts={[[28, y], [90, y]]} live={on} color={col} />
            {i === 2 ? <g><circle cx={106} cy={y} r={12} stroke={C.ink} strokeWidth={1.5} fill="none" /><T x={106} y={y + 3} c={C.ink} w={600}>M</T></g> : <Diode x={106} y={y} glow={on} color={col} kind="led" />}
            <Wire pts={[[118, y], [220, y]]} live={on} color={col} />
            <T x={150} y={y - 6} c={C.ink}>{n}</T>
            <Val x={150} y={y + 14}>{on ? fmtI(i === 0 ? E.bar : i === 1 ? 0.02 : 0.2) : 'off'}</Val>
          </g>
        )
      })}
      <Wire pts={[[290, 160], [310, 160], [310, 172]]} /><Gnd x={310} y={172} />
    </svg>
  )
}
function MapLegend() {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
      {Object.entries(NET_INFO).map(([k, v]) => (
        <div key={k} className="flex items-center gap-2"><span className="h-[3px] w-5" style={{ background: v.color, boxShadow: `0 0 6px ${v.color}` }} /><span className="text-ink/90">{v.name}</span></div>
      ))}
      <div className="col-span-2 mt-1 font-mono text-[11px] text-muted">12 V {fmtI(E.i12)} · 5 V {fmtI(E.i5)} · 3.3 V {fmtI(E.i33)}</div>
    </div>
  )
}

export function Schematic({ step }: { step: CStep }) {
  useTick(110)
  const map = { power: Power, bus: Bus, valve: Valve, led: Led, tia: Tia, i2c: I2c, sense: Sense, uln: Uln, map: MapLegend } as const
  const Comp = map[step.schematic]
  return <div className="screen p-2">{<Comp />}</div>
}
