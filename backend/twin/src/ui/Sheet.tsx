import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { store, useStore } from '../store'
import { cn } from '../lib/cn'

const spring = { type: 'spring', stiffness: 420, damping: 36, mass: 0.8 } as const
export const SHEET_W = { left: 288, right: 412 }

/**
 * Side sheet that stays out of the way. Closed: one glass key at the screen edge.
 * Open: a glass panel slides out from that edge. The 3D view is always the main thing.
 */
export function Sheet({ side, title, keyLabel, icon: Icon, width, children }: { side: 'left' | 'right'; title: string; keyLabel: string; icon: any; width?: number; children: ReactNode }) {
  const k = side === 'left' ? 'leftOpen' : 'rightOpen'
  const open = useStore((s) => s[k])
  const w = width ?? SHEET_W[side]
  const dx = side === 'left' ? -28 : 28
  return (
    <div className={cn('relative flex max-h-full min-h-0', side === 'right' && 'justify-end')}>
      <AnimatePresence initial={false} mode="popLayout">
        {open ? (
          <motion.aside
            key="sheet"
            initial={{ opacity: 0, x: dx, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: dx, scale: 0.97, transition: { duration: 0.16 } }}
            transition={spring}
            style={{ width: w, transformOrigin: side === 'left' ? 'top left' : 'top right' }}
            className="pointer-events-auto panel flex max-h-full min-h-0 flex-col max-sm:!w-[calc(100vw-24px)]"
            aria-label={title}
          >
            <div className={cn('relative flex shrink-0 items-center gap-2 px-3.5 pt-3 pb-2', side === 'right' && 'flex-row-reverse')}>
              <button onClick={() => store.set({ [k]: false })} aria-label={`Hide ${title.toLowerCase()}`} className="key h-7 w-7 !rounded-[8px] shrink-0"><X size={14} /></button>
              <span className="flex-1 truncate text-[13px] font-semibold text-ink/85">{title}</span>
            </div>
            <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden scroll-thin px-3.5 pb-3.5">{children}</div>
          </motion.aside>
        ) : (
          <motion.button
            key="key"
            initial={{ opacity: 0, x: dx / 2 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={spring}
            onClick={() => store.set({ [k]: true })}
            aria-label={`Show ${title.toLowerCase()}`}
            className="pointer-events-auto key h-10 self-start px-3.5 text-[13px] font-medium"
          >
            <Icon size={16} /> {keyLabel}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
