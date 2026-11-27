import { useState } from 'react'
import { motion } from 'motion/react'
import { Activity, Zap } from 'lucide-react'
import { fmtI, netI, netNote, netV } from '../circuit/model'
import { NET_BY, NET_OF, pinName, splitPin } from '../pcb/design'
import { store, useStore } from '../store'
import { useTick } from './Schematic'
import { cn } from '../lib/cn'

export function reading(pin: string) {
  const net = NET_OF[pin]
  const [c, p] = splitPin(pin)
  const label = `${c.ref} ${/^\d+$/.test(p) ? 'pin ' + p : ''} ${pinName(pin)}`.replace(/\s+/g, ' ')
  if (!net) return { v: 0, i: 0, live: false, label, net: 'not connected', note: 'No connection on this pin.' }
  const { v, live } = netV(net)
  return { v, i: netI(net), live: !!live, label, net, note: netNote(net, NET_BY[net].what) }
}

/** bench multimeter: red lead on the selected pin, black lead on ground */
export function Meter({ suggested }: { suggested: string[] }) {
  useTick(140)
  const probe = useStore((s) => s.probe)
  const [mode, setMode] = useState<'V' | 'A'>('V')
  const r = probe ? reading(probe) : null
  let digits = '----', unit = mode === 'V' ? 'V DC' : 'A'
  if (r) {
    if (mode === 'V') { digits = r.v.toFixed(Math.abs(r.v) >= 10 ? 2 : 3); unit = r.live ? 'V live' : 'V DC' }
    else { const s = fmtI(r.i).split(' '); digits = s[0]; unit = s[1] ?? 'A' }
  }
  return (
    <div className="screen p-2.5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 h-sec"><Activity size={13} className="text-mint" /> Multimeter</div>
        <div className="flex gap-0.5 rounded-[4px] border border-line p-0.5">
          {(['V', 'A'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={cn('h-6 w-8 rounded-[4px] text-[11px] font-semibold cursor-pointer', mode === m ? 'bg-ink text-[#0f1d2b]' : 'text-muted hover:text-ink')}>{m === 'V' ? 'V' : 'mA'}</button>
          ))}
        </div>
      </div>
      <div className="lcd flex items-baseline justify-between rounded-[4px] px-3 py-2">
        <motion.span key={probe ?? 'none'} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} className="lcd-digits text-[30px] leading-none tabular-nums">{digits}</motion.span>
        <span className="lcd-digits text-[13px]">{unit}</span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-[13px] font-medium text-ink"><span>{r ? r.label : 'Click any pin on the board'}</span>{r && <span className="font-mono text-[11px] text-accent">{r.net}</span>}</div>
      {r && <p className="mt-1 text-[13px] leading-snug text-muted">{r.note}</p>}
      <div className="mt-2 flex flex-wrap gap-1">
        {suggested.map((k) => (
          <button key={k} onClick={() => store.set({ probe: k })} className={cn('cursor-pointer rounded-[4px] border px-1.5 py-0.5 font-mono text-[11px] transition-colors', probe === k ? 'border-mint/70 bg-mint/15 text-mint' : 'border-line text-muted hover:text-ink hover:border-accent/50')}>
            <Zap size={9} className="mr-0.5 inline" />{k.replace('U7.', 'Nano ')}
          </button>
        ))}
      </div>
    </div>
  )
}
