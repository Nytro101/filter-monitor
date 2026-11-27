import { Scene } from './three/Scene'
import { ControlBar, Hint, Legend, LeftSheet, RightSheet, TopBar } from './ui/Panels'
import { TooltipProvider } from './components/ui/misc'
import { Breadcrumb, PinTooltip } from './ui/Inspect'
import { SimDock } from './ui/SimDiagrams'
import { Transport } from './ui/Transport'
import { useEffect } from 'react'
import { store, useStore } from './store'
import { SIM, newRun } from './sim/sim'
import { goLive, liveFromUrl } from './sim/live'

export default function App() {
  const mode = useStore((s) => s.mode)
  const sim = mode === 'simulate'
  // opened from the dashboard: /twin/?live=<cartridge>&hh=<household> goes straight to live Simulate mode
  useEffect(() => {
    const l = liveFromUrl()
    if (!l) return
    if (!SIM.sim) newRun(1, 'natural')
    store.goSimulate()
    store.set({ leftOpen: true, rightOpen: true }) // show the live controls and the monitor panel straight away
    goLive(l)
  }, [])
  return (
    <TooltipProvider>
      <div className="fixed inset-0">
        <div className="absolute inset-0">
          <Scene />
        </div>
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col gap-3 p-3">
          <TopBar />
          <div className="pointer-events-none absolute left-1/2 top-[66px] hidden -translate-x-1/2 md:block"><Breadcrumb /></div>
          <div className="flex min-h-0 flex-1 items-start justify-between gap-3">
            <div className="hidden lg:flex min-h-0 max-h-full"><LeftSheet /></div>
            <div className="flex flex-1 self-stretch items-end justify-center pb-1 max-lg:hidden">{sim ? <SimDock /> : <div className="hidden xl:block"><Hint /></div>}</div>
            <div className="flex min-h-0 max-h-full max-sm:absolute max-sm:inset-x-3 max-sm:bottom-[160px] max-sm:max-h-[42vh]"><RightSheet /></div>
          </div>
          <div className="relative flex flex-col items-center gap-2">
            <Legend />
            {sim ? <Transport /> : <ControlBar />}
          </div>
        </div>
      </div>
      <PinTooltip />
    </TooltipProvider>
  )
}
