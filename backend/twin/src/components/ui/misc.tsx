import * as React from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cn } from '../../lib/cn'

export function Badge({ className, tone = 'default', ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: 'default' | 'sefh' | 'isef' | 'amber' | 'coral' }) {
  const tones = {
    default: 'border-line text-muted',
    sefh: 'border-accent/50 text-accent bg-accent/10',
    isef: 'border-violet/50 text-violet bg-violet/10',
    amber: 'border-amber/50 text-amber bg-amber/10',
    coral: 'border-coral/50 text-coral bg-coral/10',
  }
  return <span className={cn('inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-[3px] text-[11px] font-semibold leading-none', tones[tone], className)} {...props} />
}

export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn('peer inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-[8px] border border-white/15 bg-black/30 shadow-[inset_0_1px_3px_rgb(0_0_0/0.45)] transition-colors data-[state=checked]:bg-[linear-gradient(180deg,#f8d46a,#eab52b)] focus-visible:outline-2 focus-visible:outline-accent', className)}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block h-4 w-4 translate-x-[2px] rounded-[8px] bg-[linear-gradient(180deg,#fff,#dbe9f7)] shadow-[0_1px_3px_rgb(0_0_0/0.45),inset_0_-1px_0_rgb(0_0_0/0.12)] transition-transform data-[state=checked]:translate-x-[17px]" />
    </SwitchPrimitive.Root>
  )
}

export const TooltipProvider = TooltipPrimitive.Provider
export function Tip({ children, text }: { children: React.ReactNode; text: string }) {
  return (
    <TooltipPrimitive.Root delayDuration={250}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content sideOffset={6} className="glass !rounded-[10px] z-50 max-w-[280px] px-2.5 py-1.5 text-[13px] leading-snug text-ink">
          {text}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-[4px] border border-line bg-white/5 px-1 font-mono text-[11px] text-muted">{children}</kbd>
}
