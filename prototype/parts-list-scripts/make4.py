import html, json
exec(open('comp.py').read())
E = html.escape
def money(v): return f"${v:,.0f}" if v >= 20 else f"${v:,.2f}"
def vend_html(vs):
    out = []
    for n, p, u, ok in vs:
        nm = f'<a href="{E(u)}">{E(n)}</a>' if u else E(n)
        out.append(f'{nm} <span class="{ "ok" if ok else "est"}">{E(p)}{" ✓" if ok else ""}</span>')
    return " · ".join(out)
tot = {'A': 0.0, 'B': 0.0}
NOT_B = {'Microcontroller', '16-bit ADC', 'Dual op-amp', 'IR LED, 850–860 nm', 'UV LED, 395 nm', 'Safety gear'}
blocks = {}
for c in C:
    m = c['main']; ch = c['cheap']
    qa = m.get('qty') or c['qty'] or 1
    la = m['each'] * qa
    if ch == SAME: lb = la; qb = qa
    else:
        qb = ch.get('qty') or c['qty'] or 1; lb = ch['each'] * qb
    inB = c['name'] not in NOT_B
    tot['A'] += la; tot['B'] += (lb if inB else la)
    c['_inB'] = inB
    c['_la'], c['_lb'], c['_qa'], c['_qb'] = la, lb, qa, qb
    uni = {'no': 'UT/UH: not available', 'sponsor': 'UT/UH: only through a sponsoring faculty lab', 'fee': 'UT/UH: instrument time with sponsor or fee'}[c['uni']]
    h = f'<div class="it"><span class="box"></span><div class="bd"><div class="l1"><b>{E(c["name"])}</b>{f" ×{c[chr(113)+chr(116)+chr(121)]}" if c["qty"] > 1 else ""}<span class="uni">{uni}</span></div><div class="desc">{E(c["desc"])}</div>'
    h += f'<div class="row main"><span class="lab">Main</span><div><b>{E(m["part"])}</b>{f" ×{qa}" if qa > 1 else ""} · <b>{money(la)}</b>{f" ({money(m[chr(101)+chr(97)+chr(99)+chr(104)])} each)" if qa > 1 and m["each"] else ""}<div class="v">{vend_html(m["vendors"])}</div></div></div>'
    if ch == SAME:
        h += '<div class="row cheap"><span class="lab">Cheaper</span><div class="g">Same part in both lists. No cheaper choice is worth the risk.</div></div>'
    else:
        h += f'<div class="row cheap"><span class="lab">{"Cheaper" if inB else "Cheaper*"}</span><div>{"" if inB else "<span class=nb>Not used in List B: the risk outweighs the saving. </span>"}<b>{E(ch["part"])}</b>{f" ×{qb}" if qb > 1 else ""} · <b>{money(lb) if lb else "$0"}</b><div class="v">{vend_html(ch["vendors"])}</div><div class="tr">{E(ch["trade"] or "")}</div></div></div>'
    if c['flag']: h += f'<div class="flag">⚠ {E(c["flag"])}</div>'
    if c['dep']: h += f'<div class="dep">Depends on: {E(c["dep"])}</div>'
    h += '</div></div>'
    blocks.setdefault(c['group'], []).append((h, la, lb if inB else la))
comp_html = ""
for g, items in blocks.items():
    sa = sum(x[1] for x in items); sb = sum(x[2] for x in items)
    comp_html += f'<h3>{E(g.split(". ",1)[1])}<span class="c">List A {money(sa)} · List B {money(sb)}</span></h3>' + "".join(x[0] for x in items)
subs = [c for c in C if c['cheap'] != SAME and c['_lb'] < c['_la']]
subs_html = "".join(f'<li><b>{E(c["name"])}{"" if c["_inB"] else " (not used in List B)"}:</b> {E(c["main"]["part"].split(",")[0])} → {E(c["cheap"]["part"])}. Saves about {money(c["_la"] - c["_lb"])}. {E(c["cheap"]["trade"] or "")}</li>' for c in subs)
CHANGES = [
 "Camera: Arducam B0240 is CS-mount with a 6 mm lens and can't focus at 1 cm. Replaced with the M12 version (RobotShop RB-Adu-210, $76.99).",
 "Pinch valves: real price is about US$480 each (NZ$943 incl. GST at John Morris), not ~$200. List A rises by about $850. They draw 0.67 A and make 8 W each.",
 "Valve drive: the ULN2803A only switches ~300 mA from 3.3 V logic, so each List A valve now gets a logic-level MOSFET (IRLZ44N) and a flyback diode.",
 "Imaging LEDs: 3-in-series strings from 12 V leave almost no headroom. Each LED now gets its own ½ W resistor from 12 V (UV 560 Ω, blue/white/green 470 Ω). The green chlorine LED moves from 5 V/47 Ω to 12 V/470 Ω.",
 "Power: List A needs 12 V at 3 A (the 30 W USB-C charger was too small). Added an inline fuse, reverse-polarity diode, switch and panel jack.",
 "5 V regulator: Pololu D24V22F5 is $26.95, not ~$12. The D24V10F5 ($13.95, 1 A) is enough for the Pi Zero and is the cheaper pick.",
 "Pumps: dye and reagent pumps must be low-flow (≤10 mL/min) for accurate 0.15–0.2 mL doses. Tubing standardized to 2 × 4 mm with 3/32\" PP barbs; List A valves need reducers to 1/16\".",
 "Added missing items: membrane support screen, bottle caps with tubing ports and vents, leak sensor, fan for List A, second set of optics (bench + device), butyl gloves, borrowed milligram balance.",
 "Nile Red: Cayman 250 mg ($75) is the cheaper source; Sigma 100 mg is $144. Weighing needs a milligram balance.",
 "Size: real pumps are about 60–75 mm long with a ~32 mm head. Six of them (List B) or three valves (List A) won't fit the 12 × 9 × 5 cm shell; plan on about 18 × 12 × 6.5 cm.",
 "Software: device firmware (command parser, pump timing, interlocks) and the Pi scheduler are not written yet.",
]
CHECKS = [
 ("Voltage", "3.3 V logic everywhere on the Nano side (ADS1115, op-amps, OLED on the Pi bus). Op-amp outputs ≤ 3.28 V stay below the ADS1115's 3.6 V input limit. 12 V for pumps, valves, LED rings. 5 V only for the Pi (Nano powered by the Pi's USB)."),
 ("Current, List A", "Peak in SAMPLE: V1 + V2 (1.34 A) + sample pump (0.3 A) + Pi through the buck (≈0.3 A at 12 V) ≈ 2 A. Needs a 12 V 3 A supply."),
 ("Current, List B", "Peak: two pumps (0.6 A) + Pi (0.3 A) + one LED ring (0.05 A) ≈ 1 A. A 12 V 2 A supply has margin."),
 ("Drivers", "ULN2803A from 3.3 V: ≈300 mA per channel. Pumps 200–300 mA OK, LEDs 14–17 mA OK, valves 670 mA not OK (MOSFET). Tie ULN COM to 12 V for the built-in flyback diodes."),
 ("Interfaces", "I²C: Nano ↔ ADS1115 at 0x48 (INA219 optional at 0x40); the Adafruit board has the pull-ups. Pi I²C ↔ OLED at 0x3C. USB CDC serial Pi ↔ Nano at 115200. CSI camera: Pi Zero uses the 22-pin connector."),
 ("Connectors", "Pumps and valves on 2-pin 5.08 mm screw terminals. 5.5 × 2.1 mm DC jack (List B) or USB-C PD trigger (List A). Tubing 2 × 4 mm, 3/32\" barbs; List A valves 1/16\" × 1/8\"."),
 ("Pins", "Nano ESP32 D2–D13 map to GPIO 5–48; none are ESP32-S3 strapping pins, and loads stay off while pins float at boot (ULN inputs pull low). D13 also drives the on-board LED; harmless."),
 ("Thermal", "List A: two 8 W valves on for ~40 minutes inside a printed box is 16 W, enough to soften PETG. Mount valves outside or add a fan and vents. ULN2803A dissipation stays under ~0.6 W with pumps only. Pi Zero needs vents."),
 ("Chemistry", "Pure DMSO only touches glass, silicone and PP. 10% DMSO touches the PC membrane and PETG cell for 10 minutes; check both after the first stains. Nitrile gloves fail against DMSO; use butyl."),
 ("Dimensions", "Pi Zero 65 × 30 mm, perfboard 58 × 40 mm, Cole-Parmer valve 69 × 25 mm, pumps ~60–75 mm. The 3D guide draws pumps and valves smaller than real; the real box is about 18 × 12 × 6.5 cm."),
]
UNI = [
 ("Electronics, fluidics, mechanical parts", "Not available. UT's Texas Inventionworks and the UH Libraries makerspace serve their own students and faculty; neither page lists a parts store open to outside students. Buy retail."),
 ("Chemicals (Nile Red, DMSO, DPD)", "Not sold to outside students. University stockrooms sell to their own departments. A sponsoring faculty lab can share a few mg of Nile Red and some DMSO, with that lab's safety approval. If any work happens in a university lab, ISEF needs Form 1C (regulated research institution) as well as Form 3."),
 ("FTIR spectra (polymer check on 10–20% of membranes)", "UT Austin Texas Materials Institute: Bruker INVENIO-R FTIR, $89/hour for external users, $32/hour for UT users, required in-person training through UTLearn; contact Dr. Hugo Celio. A bench FTIR needs an ATR accessory or microscope for single particles, so confirm with the facility. UH: core facilities and the Rice Shared Equipment Authority are open through a UH department's paperwork, so you need a UH faculty sponsor."),
 ("Milligram balance, micropipette, volumetric glass, turbidimeter, chlorine colorimeter", "Through a sponsoring lab only. Try your school chemistry lab first, then your mentor (Prof. Mace is at Texas State, outside UT/UH)."),
 ("3D printing", "Makerspaces are for enrolled students; print at school or on your own printers."),
]
ORDER = [
 ("Mouser (one cart)", "MCP6072 ×3, SFH 4550 ×3, BPW34 ×6, PN2222ATA ×3, WP7113ZGC ×2, UV5TZ-395-15 ×4, WP7113QBC/D ×4, white LEDs, IRLZ44N ×3 + 1N5819 ×3 (List A), 1N5822, fuse holder, 10 µH inductor, ½ W resistors, Nano ESP32, ADS1115, GST25A12 (List B)."),
 ("Adafruit", "SOIC-8 adapters #1212, ULN2803A #970 ×3, USB-C PD trigger #5807 (List A), OLED #938 (List A)."),
 ("Pololu", "D24V22F5 (List A) or D24V10F5 (List B)."),
 ("PiShop.us / Micro Center Houston", "Pi Zero 2 W (scarce, buy first), microSD, Pi Camera v2 + Pi Zero cable (List B), OTG cable."),
 ("RobotShop / Arducam", "Arducam IMX477 Mini HQ M12 (List A), M12 macro lens."),
 ("Thorlabs", "FGL530 (List A, or after the gel fails)."),
 ("Amazon (generic only)", "Pumps (List B) or Kamoer pumps, tubing, PP barbs, bottle caps, bottles, float switch, leak pad, mesh, coverslips, O-rings, epoxy, polarizer film, gel, wire, connectors, perfboard, fasteners, PETG, cap and resistor kits, sieves, scale, cylinder, syringes, strips, micrometer, gloves, goggles."),
 ("Through school (account needed)", "Nile Red (Cayman 30787 or Sigma 72485), DMSO (Fisher), plus SDS sheets. ISEF Form 3 before first use."),
 ("USABlueBook / Hach", "DPD total chlorine pillows (2105603 ×300 or 2105669 ×100)."),
 ("Zoro / Sterlitech", "13 mm 10 µm black PCTE membranes (ask Sterlitech for a sample pack first)."),
 ("Borrow", "Milligram balance, micropipette, volumetric flasks, turbidimeter, chlorine colorimeter (school, mentor, or a sponsoring lab); FTIR time (UT TMI $89/h or UH via a sponsor)."),
]
CSS = """@page { size: letter; margin: 0.6in 0.65in; }
body { font-family: "Helvetica Neue", Arial, sans-serif; font-size: 10.6pt; line-height: 1.42; color: #17262d; }
h1 { font-size: 24pt; line-height: 1.1; margin: 0 0 4px; color: #0b5c66; } h2 { font-size: 17pt; color: #0b5c66; margin: 0 0 6px; }
h3 { font-size: 12.5pt; margin: 18px 0 4px; padding-bottom: 3px; border-bottom: 1.2pt solid #0b5c66; display: flex; justify-content: space-between; page-break-after: avoid; }
h3 .c { font-size: 10pt; font-weight: 600; color: #0b5c66; }
.meta, .g { color: #5a6c74; } p { margin: 0 0 8px; }
ul { padding-left: 18px; margin: 0 0 8px; } li { margin-bottom: 4px; }
.it { display: flex; gap: 9px; padding: 8px 0; border-bottom: 0.5pt solid #dfe7ea; page-break-inside: avoid; }
.bd { flex: 1; } .box { flex: none; width: 10px; height: 10px; border: 1.2pt solid #0b7480; border-radius: 2px; margin-top: 4px; }
.l1 { display: flex; gap: 6px; align-items: baseline; } .l1 .uni { margin-left: auto; font-size: 8.4pt; color: #6a7b82; white-space: nowrap; }
.desc { color: #3b4c53; font-size: 9.8pt; margin-bottom: 3px; }
.row { display: flex; gap: 8px; margin-top: 3px; font-size: 9.8pt; } .row .lab { flex: none; width: 54px; font-size: 8.4pt; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; padding-top: 1px; }
.main .lab { color: #0b5c66; } .cheap .lab { color: #8a5d00; }
.v { font-size: 9pt; color: #45565d; } .ok { color: #17262d; } .est { color: #7a8a90; }
.tr { font-size: 9pt; color: #5d4a1c; }
.nb { color: #8a3b12; font-weight: 600; }
.flag { margin-top: 4px; font-size: 9.2pt; color: #8a3b12; } .dep { font-size: 9pt; color: #5a6c74; }
.kv p { margin: 0 0 6px; } a { color: #0b7480; text-decoration: none; } .pb { page-break-before: always; }
.big p { font-size: 11.6pt; }"""
doc = f"""<!doctype html><html><head><meta charset="utf-8"><title>Filter Health Monitor Complete Components</title><style>{CSS}</style></head><body>
<h1>Filter Health Monitor<br>Complete Components List</h1>
<p class="meta">Main and cheaper picks side by side · prices checked {CHECKED} · Vatsal</p>
<div class="big"><p><b>List A, lab grade (all Main picks, valve design):</b> about <b>{money(tot['A'])}</b> for the whole project, including spares, validation gear, chemicals and tools.</p>
<p><b>List B, low cost (Cheaper picks where they are safe, no-valve design):</b> about <b>{money(tot['B'])}</b> for the whole project. Skip the tools you own (about $80) and it drops to about {money(tot['B']-80)}.</p>
<p><b>Parts inside one finished home unit:</b> about $2,000 with List A (the three lab valves alone are ~$1,440) and about $325 with List B. The earlier $230 estimate missed the real regulator price, connectors, caps, protection parts and bottle fittings.</p><p><b>Running cost at home:</b> about $4–5 a month, mostly DPD reagent.</p></div>
<p><b>How to read prices:</b> a ✓ means the price was read from that store's page on {CHECKED}. Gray prices with ~ are typical prices from stores that block automated checks (Amazon, Thorlabs, Sterlitech, Micro Center); confirm them before ordering. Each component shows its Main pick, then the Cheaper pick right below it with the trade-offs.</p>
<h3>What changed from the earlier list</h3><ul>{''.join(f'<li>{E(x)}</li>' for x in CHANGES)}</ul>
<h2 style="margin-top:20px">Compatibility check</h2><p class="g">I tried to prove the design wrong. These are the results, with the fixes already applied to the list.</p>
<div class="kv">{''.join(f'<p><b>{E(a)}:</b> {E(b)}</p>' for a, b in CHECKS)}</div>
<div class="pb"></div><h2>Components</h2>{comp_html}
<div class="pb"></div><h2>Lower-cost substitutes at a glance</h2><ul>{subs_html}</ul>
<h2 style="margin-top:18px">UT Austin and University of Houston sourcing</h2><p class="g">The list changed, so I checked which items a high school student could get through UT Austin or UH channels.</p>
<div class="kv">{''.join(f'<p><b>{E(a)}:</b> {E(b)}</p>' for a, b in UNI)}</div>
<div class="pb"></div><h2>Rebuilt list: where each item comes from</h2><p class="g">The full list above, regrouped by source with the university findings applied. Everything not marked Borrow is a retail purchase.</p>
<div class="kv">{''.join(f'<p><b>{E(a)}:</b> {E(b)}</p>' for a, b in ORDER)}</div>
</body></html>"""
open('complete.html', 'w').write(doc)
# JSON for the 3D guide parts tab
J = []
for g, _ in blocks.items():
    rows = []
    for c in [x for x in C if x['group'] == g]:
        m, ch = c['main'], c['cheap']
        rows.append(dict(n=c['name'], q=c['_qa'], d=c['desc'], m=m['part'], mp=round(c['_la'], 2), mv=", ".join(f"{v[0]} {v[1]}" for v in m['vendors']),
                         c=None if ch == SAME else ch['part'], b=c['_inB'], cp=None if ch == SAME else round(c['_lb'], 2), t=None if ch == SAME else ch['trade'], f=c['flag'], u=c['uni']))
    J.append([g, rows])
json.dump(dict(checked=CHECKED, totA=round(tot['A']), totB=round(tot['B']), groups=J), open('parts.json', 'w'), ensure_ascii=False)
print(round(tot['A']), round(tot['B']))
