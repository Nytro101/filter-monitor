import html
exec(open('make2.py').read())
E = html.escape
def price(v): return f"${v:,.0f}" if v >= 10 or v == int(v) else f"${v:,.2f}"
def section(sec, rows):
    sub = sum(q * e for _, _, q, e, _, _, f in rows if f is None)
    items = []
    for part, exact, q, each, vend, note, flag in rows:
        if q == 0 and each == 0 and not vend:  # "counted elsewhere" rows
            items.append(f'<div class="it skip"><span class="box"></span><div><b>{E(part)}</b> <span class="g">already counted: {E(exact)}</span></div></div>'); continue
        cost = f"{price(q * each)}" if each else "free / borrow"
        qty = f"×{q}" if q and q != 1 else ""
        buy = ", ".join(f'<a href="{E(u)}">{E(n)}</a>' if u else E(n) for n, u in vend) or "lab access"
        tag = ' <span class="tag">optional</span>' if flag == 'opt' else ' <span class="tag">skip if you own it</span>' if flag == 'have' else ''
        items.append(f'<div class="it"><span class="box"></span><div><div class="l1"><b>{E(part)}</b> {qty}<span class="c">{cost}</span></div>'
                     f'<div class="l2">{E(exact)} · buy at {buy}{tag}</div>{f"<div class=l3>{E(note)}</div>" if note else ""}</div></div>')
    title = sec.split('. ', 1)[1] if '. ' in sec else sec
    return f'<h3>{E(title)}<span class="c">{price(sub)}</span></h3>' + ''.join(items)
def listblock(S, label, intro):
    return f'<div class="pb"></div><h2>{label}</h2><p class="intro">{intro}</p>' + ''.join(section(s, r) for s, r in S)
tot = lambda s: sum(s)
summary = f"""
<h1>Filter Health Monitor<br>Parts Lists</h1>
<p class="meta">Particles + chlorine + microplastics · Vatsal · November 2026</p>
<div class="big">
<p><b>List B, low cost (start here):</b> about <b>{price(tot(sB))}</b> for the whole project, or <b>{price(tot(sB[1:]))}</b> if you already bought the base unit. One finished home unit holds about <b>$230</b> of parts.</p>
<p><b>List A, lab grade:</b> about <b>{price(tot(sA))}</b> for the whole project, or <b>{price(tot(sA[1:]))}</b> without the base unit. One finished home unit holds about <b>$950</b> of parts.</p>
<p><b>Running cost at home:</b> about $4–5 a month for either list, mostly chlorine reagent.</p>
</div>
<h3>What is different between the two</h3>
<p>Both lists use the same sensing chips, the same chemistry and the same validation tests. List A adds valves, brand-name pumps, a better camera and a lab-grade light filter. List B drops the valves (each line gets its own cheap pump, and a stopped pump seals its line) and uses a Pi Camera v2, an orange gel filter and a plain 12 V adapter.</p>
<h3>The rule for List B</h3>
<p>Order List B. Run the December calibration and recovery tests. Upgrade only the part whose test fails:</p>
<ul class="plain">{''.join(f'<li><b>{E(a)}</b> → {E(b)} ({E(c)}). Upgrade if: {E(d[0].lower() + d[1:])}.</li>' for a, b, c, d in UP)}</ul>
<h3>How to order</h3>
<ul class="plain">
<li><b>DigiKey:</b> one order for every chip, LED, photodiode and transistor.</li>
<li><b>Micro Center Houston:</b> Pi Zero 2 W, Pi Camera, microSD, cables. Same-day pickup.</li>
<li><b>Amazon:</b> generic hardware only (kits, tubing, fittings, bottles, film, tools).</li>
<li><b>School:</b> Nile Red, DMSO and acetone. Order through your teacher, keep the SDS sheets, and fill out ISEF Form 3 before first use.</li>
<li><b>Keep sensing chips genuine.</b> Marketplace ADS1115 boards are often relabeled cheaper chips.</li>
</ul>
<p class="g">All prices are estimates from typical listings. Check each one before ordering. Blue store names are links to a search for that exact part.</p>
"""
CSS = """
@page { size: letter; margin: 0.7in 0.75in; }
body { font-family: "Helvetica Neue", Arial, sans-serif; font-size: 11.5pt; line-height: 1.45; color: #17262d; }
h1 { font-size: 26pt; line-height: 1.1; margin: 0 0 6px; color: #0b5c66; }
h2 { font-size: 20pt; margin: 0 0 4px; color: #0b5c66; }
h3 { font-size: 13.5pt; margin: 22px 0 6px; padding-bottom: 4px; border-bottom: 1.2pt solid #0b5c66; display: flex; justify-content: space-between; page-break-after: avoid; }
h3 .c { font-weight: 600; color: #0b5c66; }
.meta { color: #5a6c74; margin: 0 0 18px; }
.intro { color: #5a6c74; margin: 0 0 6px; }
.big p { font-size: 12.5pt; margin: 0 0 10px; }
.g { color: #5a6c74; }
ul.plain { margin: 0 0 6px; padding-left: 18px; } ul.plain li { margin-bottom: 5px; }
.it { display: flex; gap: 10px; padding: 7px 0; border-bottom: 0.5pt solid #e1e8ea; page-break-inside: avoid; }
.it > div { flex: 1; }
.box { flex: none; width: 11px; height: 11px; border: 1.2pt solid #0b7480; border-radius: 2px; margin-top: 4px; }
.l1 { display: flex; gap: 6px; align-items: baseline; }
.l1 .c { margin-left: auto; font-weight: 600; white-space: nowrap; }
.l2 { color: #33444b; font-size: 10.5pt; }
.l3 { color: #6a7b82; font-size: 10pt; }
.skip { color: #6a7b82; } .skip .box { border-color: #c5d0d3; }
.tag { font-size: 8.5pt; background: #fbf0d6; color: #8a5d00; padding: 0 6px; border-radius: 6px; }
a { color: #0b7480; text-decoration: none; }
.pb { page-break-before: always; }
"""
doc = f"""<!doctype html><html><head><meta charset="utf-8"><title>Filter Health Monitor Parts Lists</title><style>{CSS}</style></head><body>
{summary}
{listblock(SB, 'List B · Low cost (start here)', 'No-valve design. Tick each box as you order. Section totals are on the right.')}
{listblock(SA, 'List A · Lab grade', 'Valve design, as shown in the 3D guide. Tick each box as you order.')}
</body></html>"""
open('parts_plain.html', 'w').write(doc)
