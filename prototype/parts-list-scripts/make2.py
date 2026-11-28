import urllib.parse as up, html
dk = lambda q: ("DigiKey", "https://www.digikey.com/en/products/result?keywords=" + up.quote(q))
az = lambda q: ("Amazon", "https://www.amazon.com/s?k=" + up.quote_plus(q))
ada = lambda n: ("Adafruit", f"https://www.adafruit.com/product/{n}")
L = lambda name, url: (name, url)
exec(open('listA.part').read())
SA = S
# premium list edits
fl = SA[1][1]
fl[:] = [r for r in fl if not r[0].startswith('Pinch valves (budget)')]
for r in fl:
    if r[0].startswith('Pinch valves (lab'):
        r[0] = 'Pinch valves V0, V1, V2'; r[5] = 'Lab grade, no wetted seals. Match tubing to the valve'; r[6] = None
SA[1] = ("2. Device and fluidics (valve design, as in the 3D guide)", fl)
extra_val = [
 ["Kitchen scale, 0.1 g", "Digital, 500 g × 0.1 g", 1, 12.00, [az("digital scale 0.1g 500g")], "Pump calibration, volume checks", None],
 ["Table salt", "For the carryover test", 1, 1.00, [("Grocery store", "")], "Conductivity tracer", None],
 ["Turbidity reference", "School or university turbidimeter", 1, 0.00, [], "Borrow", None],
]
SA[6][1].extend(extra_val)
SA[4][1].append(["Leak sensor", "Water leak sensor pad", 1, 3.00, [az("water leak sensor module")], "Stops all pumps if wet", None])

SB = [
("1. Base unit (Stage 1: particles), same genuine parts", [r for r in SA[0][1]]),
("2. Device and fluidics (no-valve design: a stopped pump seals its line)", [
 ["Peristaltic pumps", "Generic 12 V peristaltic dosing pump, silicone tube", 6, 10.00, [az("12V peristaltic dosing pump silicone tube")], "Before, after, membrane sample, waste, dye, reagent", None],
 ["Tubing", "Platinum-cured silicone, 1/16\" ID × 1/8\" OD", 1, 12.00, [az("platinum cured silicone tubing 1/16 ID 1/8 OD")], "3 m; DMSO-safe", None],
 ["Barbed fittings", "1/16\" barb tees + straights, polypropylene", 1, 10.00, [az("1/16 barbed tee connector polypropylene kit")], "", None],
 ["Bulkhead fitting", "1/8\" barb bulkhead, polypropylene", 1, 8.00, [az("1/8 barb bulkhead fitting plastic")], "Into the pitcher", None],
 ["Before jug", "2 L HDPE bottle with cap", 1, 5.00, [az("2 liter HDPE bottle with cap")], "Home version: T-fitting on the cold line", None],
 ["Waste bottle", "100 mL glass media bottle", 1, 12.00, [az("100ml glass media bottle GL45")], "Vented cap", None],
 ["Float switch", "Small vertical float switch", 1, 8.00, [az("mini vertical float switch")], "Pack", None],
 ["Window glass", "Microscope slides", 1, 6.00, [az("microscope slides plain glass")], "Cut to 8 × 8 mm", None],
 ["Window adhesive", "Clear 2-part epoxy", 1, 7.00, [az("clear 2 part epoxy 5 minute")], "", None],
 ["Leak sensor", "Water leak sensor pad", 1, 3.00, [az("water leak sensor module")], "Stops all pumps if wet", None],
]),
("3. Chlorine module", [
 ["Green LED, 525 nm", "Kingbright WP7113ZGC", 2, 0.45, [dk("WP7113ZGC")], "", None],
 ["Photodiode + amplifier", "BPW34 + MCP6072 (counted in section 1)", 0, 0, [], "", None],
 ["Reagent pump", "One of the 6 generic pumps (section 2)", 0, 0, [], "", None],
 ["DPD reagent", "Hach 2105669, DPD total chlorine pillows, 10 mL, pk/100", 1, 40.00, [L("Hach", "https://www.hach.com/search?q=2105669")], "Same reagent as List A", None],
 ["Reagent bottles", "15 mL amber bottles", 1, 8.00, [az("15ml amber glass bottle")], "Pack", None],
]),
("4. Microplastic module", [
 ["Membranes", "Sterlitech black PCTE, 10 µm, 13 mm", 1, 0.00, [L("Sterlitech", "https://www.sterlitech.com"), L("Thomas Sci", "https://www.thomassci.com/p/black-polycarbonate-pcte-membrane-filters")], "Ask for a sample pack first; full pack ≈ $120", None],
 ["Cell window", "Ø15 mm round coverslip, #1.5", 1, 10.00, [az("15mm round glass coverslip 1.5")], "Pack", None],
 ["O-rings", "EPDM assortment", 1, 10.00, [az("EPDM o-ring assortment kit")], "EPDM holds up to DMSO", None],
 ["UV LED, 395 nm", "Bivar UV5TZ-395-15", 4, 1.00, [dk("UV5TZ-395-15")], "3 + spare", None],
 ["Blue LED, 465 nm", "Kingbright WP7113QBC/D", 4, 0.50, [dk("WP7113QBC/D")], "3 + spare", None],
 ["White LED", "Any 5 mm white", 1, 6.00, [az("5mm white LED pack")], "Pack", None],
 ["Longpass filter", "Orange lighting gel sheet (Rosco or Lee)", 1, 8.00, [az("orange gel filter sheet Rosco"), L("Rosco", "https://us.rosco.com")], "Rosco swatch books are often free", None],
 ["Polarizer film", "Linear polarizing film sheet", 1, 10.00, [az("linear polarizing film sheet")], "Cut 2 pieces", None],
 ["Camera", "Raspberry Pi Camera Module v2", 1, 25.00, [L("Micro Center", "https://www.microcenter.com/search/search_results.aspx?Ntt=raspberry+pi+camera+module+v2"), dk("Raspberry Pi Camera Module 2")], "Turn the lens out for close focus", None],
 ["Camera cable", "Pi Zero camera ribbon, 15 to 22 pin", 1, 5.00, [az("raspberry pi zero camera cable 22 pin")], "", None],
 ["Dye bottles", "30 mL amber glass", 1, 9.00, [az("30ml amber glass bottle")], "Pack", None],
]),
("5. Brains, power and wiring", [
 ["Computer", "Raspberry Pi Zero 2 W", 1, 15.00, [L("Micro Center", "https://www.microcenter.com/search/search_results.aspx?Ntt=raspberry+pi+zero+2+w"), dk("Raspberry Pi Zero 2 W")], "", None],
 ["microSD card", "32 GB, A1, name brand", 1, 8.00, [az("SanDisk 32GB microSD A1")], "", None],
 ["Nano to Pi cable", "Micro-USB OTG to USB-C, short", 1, 7.00, [az("micro usb OTG to usb c cable short")], "", None],
 ["Power adapter", "12 V 2 A wall adapter, UL listed", 1, 9.00, [az("12V 2A power adapter UL listed 5.5x2.1")], "", None],
 ["DC jack", "5.5 × 2.1 mm panel jack", 1, 3.00, [az("5.5x2.1mm DC panel mount jack")], "", None],
 ["5 V buck", "LM2596 module", 1, 5.00, [az("LM2596 buck converter module")], "Set to 5.1 V before connecting", None],
 ["Analog supply filter", "10 µH inductor + 100 µF cap", 1, 3.00, [dk("10uH inductor through hole")], "Keeps buck noise off the sensors", None],
 ["Driver chip", "TI ULN2803AN, DIP-18", 3, 1.00, [dk("ULN2803AN")], "2 + spare; COM to 12 V", None],
 ["DIP-18 socket", "0.3\" DIP-18", 2, 0.40, [dk("DIP-18 socket")], "", None],
 ["Perfboard", "≈ 60 × 40 mm", 1, 9.00, [az("perfboard prototype board pack")], "Pack", None],
 ["Female headers", "2.54 mm strips", 1, 7.00, [az("2.54mm female header strip")], "", None],
 ["Screw terminals", "2-pin, 5.08 mm", 1, 8.00, [az("2 pin screw terminal 5.08mm pcb")], "Pack, need 12", None],
 ["Status LED + button", "3 mm LED + 220 Ω, 6 mm tactile", 1, 6.00, [az("6mm tactile button 3mm LED kit")], "", None],
 ["Display", "1.3\" I²C OLED (SH1106)", 1, 9.00, [az("1.3 inch OLED I2C SH1106")], "Results also show on a laptop", "opt"],
 ["Standoffs", "M2.5 × 12 mm kit", 1, 10.00, [az("M2.5 standoff kit nylon brass")], "", None],
 ["Inserts + screws", "M3 heat-set inserts + M3 × 8 screws", 1, 12.00, [az("M3 heat set inserts kit screws")], "", None],
 ["Hookup wire", "22 AWG + 26 AWG stranded", 1, 15.00, [az("22 AWG stranded hookup wire kit")], "", None],
 ["Heat-shrink", "Assorted", 1, 7.00, [az("heat shrink tubing kit")], "", None],
]),
("6. Chemicals (order through your school with your designated supervisor)", [
 ["Nile Red", "Smallest vial available, ≥ 98%, or a few mg from a university lab", 1, 60.00, [L("Fisher", "https://www.fishersci.com/us/en/catalog/search/products?keyword=nile+red")], "Whole project needs ≈ 3–5 mg", None],
 ["DMSO", "≥ 99.9%, 100 mL", 1, 15.00, [az("DMSO 99.9% 100ml glass bottle")], "Glass bottle, sealed", None],
 ["Acetone", "Pure acetone", 1, 8.00, [("Hardware store", "")], "One-time staining comparison", None],
 ["Distilled water", "4 L", 1, 2.00, [("Grocery store", "")], "", None],
 ["Bleach", "Unscented, plain", 1, 4.00, [("Grocery store", "")], "Chlorine standards", None],
 ["Isopropyl alcohol", "99%", 1, 8.00, [("Pharmacy", "")], "Cleaning", None],
]),
("7. Validation and aging, same as List A", [r for r in SA[6][1]]),
("8. Tools and safety, same as List A", [r for r in SA[7][1]]),
]
UP = [
 ["Pi Camera v2", "Arducam IMX477 Mini HQ + M12 macro lens", "+ ≈ $45", "Weak polymers (PVC, PP) fail recovery ≥ 85%"],
 ["Orange gel", "Hoya orange glass camera filter, then Thorlabs FGL530", "+ ≈ $20 / + ≈ $80", "Blank membranes too bright, or blanks > 2 particles"],
 ["Generic dye and reagent pumps", "Kamoer NKP ×2", "+ ≈ $20", "Pumped mass spread over 3% across 10 runs"],
 ["No valves", "One pinch valve where a line leaks or carries over", "+ ≈ $20 each", "Leak test (1 h stopped) or salt carryover test fails"],
 ["LM2596 buck", "Pololu D24V22F5", "+ ≈ $7", "20-reading CV above 1% (trans) or 5% (scatter)"],
 ["Membrane sample pack", "Full pack of 100", "+ ≈ $120", "Sample pack runs out"],
]
def money(v): return f"${v:,.2f}"
def render(S, key):
    out, secs, opt, have = [], [], 0.0, 0.0
    for sec, rows in S:
        sub, body = 0.0, []
        for part, exact, q, each, vend, note, flag in rows:
            line = q * each
            if flag == 'opt': opt += line
            elif flag == 'have': have += line
            else: sub += line
            v = " · ".join(f'<a href="{html.escape(u)}">{html.escape(n)}</a>' if u else html.escape(n) for n, u in vend) or "–"
            tag = ' <span class="tag">optional</span>' if flag == 'opt' else ' <span class="tag">if needed</span>' if flag == 'have' else ''
            body.append(f"<tr><td class=cb>☐</td><td><b>{html.escape(part)}</b>{tag}{f'<br><span class=n>{html.escape(note)}</span>' if note else ''}</td><td>{html.escape(exact)}</td><td class=r>{q if q else '–'}</td><td class=r>{money(each) if each else '–'}</td><td class=r>{money(line) if line else '–'}</td><td>{v}</td></tr>")
        secs.append(sub)
        out.append(f'<h2 class=band>{key} · {html.escape(sec)}</h2><table><thead><tr><th class=cb></th><th style="width:21%">Part</th><th style="width:29%">Exact part</th><th class=r style="width:5%">Qty</th><th class=r style="width:8%">Each (est.)</th><th class=r style="width:8%">Line</th><th>Where to buy</th></tr></thead><tbody>{"".join(body)}</tbody><tfoot><tr><td colspan=5 class=r>Section subtotal (required)</td><td class=r><b>{money(sub)}</b></td><td></td></tr></tfoot></table>')
    return "".join(out), secs, opt, have
def stores(S):
    g = {}
    for sec, rows in S:
        for part, exact, q, each, vend, note, flag in rows:
            if not vend or flag == 'have': continue
            st = vend[0][0]; e = g.setdefault(st, [[], 0.0])
            e[0].append(f"{html.escape(part)}{' ×' + str(q) if q and q > 1 else ''}"); e[1] += q * each if flag != 'opt' else 0
    order = sorted(g.items(), key=lambda kv: -kv[1][1])
    return '<table><thead><tr><th style="width:14%">Store</th><th>What to get there</th><th class=r style="width:10%">Est. subtotal</th></tr></thead><tbody>' + ''.join(f"<tr><td><b>{k}</b></td><td>{', '.join(v[0])}</td><td class=r>{money(v[1])}</td></tr>" for k, v in order) + '</tbody></table>'
hA, sA, oA, vA = render(SA, 'A')
hB, sB, oB, vB = render(SB, 'B')
names = ['Base unit (skip if already bought)', 'Device and fluidics', 'Chlorine module', 'Microplastic module', 'Brains, power, wiring', 'Chemicals', 'Validation and aging', 'Tools and safety']
cmp = "".join(f"<tr><td>{n}</td><td class=r>{money(a)}</td><td class=r>{money(b)}</td></tr>" for n, a, b in zip(names, sA, sB))
cmp += f"<tr class=tot><td>Total required</td><td class=r>{money(sum(sA))}</td><td class=r>{money(sum(sB))}</td></tr>"
cmp += f"<tr><td>Total if the base unit is already bought</td><td class=r>{money(sum(sA[1:]))}</td><td class=r>{money(sum(sB[1:]))}</td></tr>"
cmp += f"<tr><td>Prototype hardware, sections 1–5 (includes bench parts, kits, packs and spares)</td><td class=r>{money(sum(sA[:5]))}</td><td class=r>{money(sum(sB[:5]))}</td></tr>"
cmp += "<tr class=tot><td>Parts inside one finished home unit (per house)</td><td class=r>≈ $950</td><td class=r>≈ $230</td></tr>"
cmp += f"<tr><td class=n>Optional items · tools you may own</td><td class='r n'>{money(oA)} · {money(vA)}</td><td class='r n'>{money(oB)} · {money(vB)}</td></tr>"
up_rows = "".join(f"<tr><td><b>{html.escape(a)}</b></td><td>{html.escape(b)}</td><td class=r>{html.escape(c)}</td><td>{html.escape(d)}</td></tr>" for a, b, c, d in UP)
CSS = open('bom.html').read().split('<style>')[1].split('</style>')[0]
doc = f"""<!doctype html><html><head><meta charset="utf-8"><title>Filter Health Monitor: Two Parts Lists</title><style>{CSS}
.tot td {{ font-weight: 700; border-top: 1pt solid #0b5c66; }}
body {{ font-size: 9.6pt !important; line-height: 1.35; }}
td {{ padding: 5px 7px !important; }}
tbody tr:nth-child(even) td {{ background: #f6f9fa; }}
.cb {{ width: 2.5%; color: #0b7480; font-size: 11pt; text-align: center; }}
h2.band {{ background: #0b5c66; color: #fff; padding: 5px 9px; border-radius: 5px; font-size: 11pt; margin-top: 16px; }}
.n {{ font-size: 8.4pt !important; }}
th {{ font-size: 8.6pt !important; }}
.pb {{ page-break-before: always; }}
.lead {{ font-size: 9.5pt; margin: 4px 0 8px; }}
</style></head><body>
<h1>Filter Health Monitor: Two Parts Lists</h1>
<p class="sub">IR turbidity base unit + chlorine (DPD) + microplastic (Nile Red) modules · Vatsal · November 2026</p>
<p class="lead"><b>List A, lab grade:</b> the valve design shown in the 3D guide, with brand-name pumps, lab pinch valves, the Arducam camera and the Thorlabs filter. <b>List B, low cost:</b> a no-valve design (every line has its own pump; a stopped peristaltic pump seals its line), a Pi Camera v2, an orange gel filter and a plain 12 V supply. Both lists keep the same sensing chips, chlorine method, classifier and every validation test.</p>
<table style="width:70%"><thead><tr><th>Section</th><th class=r>List A, lab grade</th><th class=r>List B, low cost</th></tr></thead><tbody>{cmp}</tbody></table>
<p class="sub" style="margin-top:6px">All prices are estimates from typical listings; check each link before ordering. Links open a store search for the exact part number, so they keep working when a listing changes. Running cost at home for either list: about $4–5 per month, mostly DPD reagent.</p>
<h2>How to order (both lists)</h2>
<ul class="notes">
<li><b>DigiKey, one order:</b> every chip, LED, photodiode and transistor. DigiKey also stocks the Adafruit boards.</li>
<li><b>Micro Center Houston:</b> Pi Zero 2 W, Pi Camera, microSD, cables. Same-day pickup, no shipping.</li>
<li><b>Amazon:</b> generic hardware only (kits, tubing, fittings, bottles, film, tools). Pick sellers with real reviews and listed specs.</li>
<li><b>Keep the sensing chips genuine:</b> marketplace ADS1115 boards are often relabeled lower-resolution chips, and clone op-amps can miss datasheet values.</li>
<li><b>Power:</b> UL-listed 12 V adapter (List B) or a name-brand USB-C PD charger that lists 12 V (List A).</li>
<li><b>Chemicals:</b> Sigma-Aldrich and Fisher need a school account. Order through your teacher, keep the SDS sheets, and fill ISEF Form 3 before first use.</li>
<li><b>Tubing:</b> match tubing size to each pump head and valve before cutting.</li>
<li><b>Reference plastics:</b> grind known PE, PET, PVC and PP items and sieve to 50–300 µm. You know the polymer, and it costs almost nothing.</li>
</ul>
<h2>List B: when to upgrade a part</h2>
<p class="lead">Order List B first. Run the December calibration and recovery tests. Upgrade only the part whose test fails.</p>
<table><thead><tr><th style="width:18%">List B part</th><th style="width:32%">Upgrade to</th><th class=r style="width:12%">Extra cost</th><th>Upgrade if this test fails</th></tr></thead><tbody>{up_rows}</tbody></table>
<div class="pb"></div><h1 style="font-size:16pt">List A: lab grade</h1><p class="sub">Valve design, as shown in the 3D guide. Tick the box as you order.</p>
<h2>Shopping list by store</h2>{stores(SA)}
<div class="pb"></div>{hA}
<div class="pb"></div><h1 style="font-size:16pt">List B: low cost (recommended start)</h1><p class="sub">No-valve design. Same sensing chips, chemistry and validation. Tick the box as you order.</p>
<h2>Shopping list by store</h2>{stores(SB)}
<div class="pb"></div>{hB}
</body></html>"""
open('two_lists.html', 'w').write(doc)
print('A', [round(x) for x in sA], round(sum(sA)), 'B', [round(x) for x in sB], round(sum(sB)))
