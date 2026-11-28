# Master component list: main pick + cheaper pick side by side.
# Prices: ok=True means read from the store page on Nov 2, 2026. ok=False = typical price, store blocks automated checks.
import urllib.parse as up
CHECKED = "November 2, 2026"
def mz(q): return "https://www.mouser.com/c/?q=" + up.quote(q)
def dk(q): return "https://www.digikey.com/en/products/result?keywords=" + up.quote(q)
def az(q): return "https://www.amazon.com/s?k=" + up.quote_plus(q)
def V(name, price, url="", ok=True): return (name, price, url, ok)
SKIP = None
# uni: 'no' = not available through UT Austin / UH channels; 'sponsor' = possible through a sponsoring lab; 'fee' = instrument time for a fee
C = []
def add(group, name, qty, desc, main, cheap, uni="no", flag="", dep=""):
    C.append(dict(group=group, name=name, qty=qty, desc=desc, main=main, cheap=cheap, uni=uni, flag=flag, dep=dep))
def pick(part, each, vendors, trade=None, qty=None):
    return dict(part=part, each=each, vendors=vendors, trade=trade, qty=qty)
SAME = "same"

G = "1. Control and sensing electronics"
add(G, "Microcontroller", 1, "Runs all sensing and actuation: LED timing, ADC reads, pumps, valves, LED rings. Talks to the Pi over USB serial.",
    pick("Arduino Nano ESP32 (ABX00083 with headers / ABX00092)", 19.30, [V("Mouser", "$19.30", mz("ABX00083")), V("Arduino Store", "$18.30", "https://store-usa.arduino.cc/products/nano-esp32")]),
    pick("Generic ESP32-S3 dev board", 9.00, [V("Amazon", "~$8–12", az("ESP32-S3 dev board"), False), V("AliExpress", "~$6–9", "", False)],
         "Performance: same chip family. Durability: varies by seller. Warranty: none. Support: no official docs; pin map differs, so the firmware and the 3D guide's wiring change. Compatibility risk: medium."),
    dep="Pin plan, firmware and breadboard map all assume the Nano ESP32.")
add(G, "16-bit ADC", 1, "Reads the three amplifier outputs: A0 transmission, A1 scatter, A2 chlorine. 125 µV per count at gain 1.",
    pick("Adafruit ADS1115 breakout #1085", 14.95, [V("Adafruit", "$14.95", "https://www.adafruit.com/product/1085"), V("Mouser", "$14.95", mz("1085 adafruit ads1115"))]),
    pick("Generic ADS1115 module", 5.00, [V("Amazon", "~$4–6", az("ADS1115 module"), False), V("AliExpress", "~$2–4", "", False)],
         "Performance: many listings ship relabeled 12-bit ADS1015 chips, which wrecks the scatter signal. Warranty: none. Support: none. Compatibility risk: high; test noise and step size on arrival."),
    dep="Inputs must stay below 3.6 V (VDD + 0.3 V); the op-amp outputs top out at 3.28 V, so this holds.")
add(G, "Dual op-amp", 3, "Transimpedance amplifiers that turn photodiode current into voltage. One for Stage 1 (two channels), one for chlorine, one spare.",
    pick("Microchip MCP6072-E/SN (SOIC-8)", 1.16, [V("Mouser", "$1.16", mz("MCP6072-E/SN")), V("DigiKey", "listed, price not shown to check", dk("MCP6072-E/SN"), False)]),
    pick("Microchip MCP6002-I/SN", 0.45, [V("Mouser", "~$0.40–0.50", mz("MCP6002-I/SN"), False), V("DigiKey", "~$0.40–0.50", dk("MCP6002-I/SN"), False)],
         "Performance: offset up to 4.5 mV versus 0.15 mV, which shifts low-turbidity readings. Durability, warranty, support: same as main (Microchip). Compatibility: same pinout. Saves under $3; not worth it."),
    dep="Tie the unused half of the chlorine op-amp as a buffer on VREF so it can't oscillate.")
add(G, "SOIC-8 to DIP adapter", 1, "Lets the surface-mount op-amps plug into a breadboard or perfboard. Pack of 6.",
    pick("Adafruit #1212 (6-pack)", 2.95, [V("Adafruit", "$2.95", "https://www.adafruit.com/product/1212"), V("Amazon", "~$6 for 20", az("SOIC-8 to DIP adapter"), False)]), SAME)
add(G, "IR LED, 850–860 nm", 3, "Stage 1 light source, narrow ±3° beam. Three so the bench unit and the device each get one, plus a spare.",
    pick("ams OSRAM SFH 4550", 0.98, [V("Mouser", "$0.98", mz("SFH 4550")), V("DigiKey", "listed", dk("SFH 4550"), False)]),
    pick("Generic 850 nm 5 mm IR LED", 0.20, [V("Amazon", "~$6 for 30", az("850nm 5mm IR LED"), False), V("AliExpress", "~$3 for 50", "", False)],
         "Performance: unknown intensity and a much wider beam, so less light reaches PD1 and the simulator numbers no longer match. Support: no datasheet. Compatibility risk: medium. Saves under $3."),
    dep="Mouser lists the SFH 4550 at 850 nm (centroid); the datasheet peak is 860 nm. Same part.")
add(G, "Photodiode", 6, "PD1 transmission, PD2 scatter, PD3 chlorine. Six covers the bench unit, the device and spares.",
    pick("Vishay BPW34", 1.37, [V("Mouser", "$1.37", mz("BPW34")), V("DigiKey", "listed", dk("BPW34"), False)]), SAME)
add(G, "NPN transistor", 3, "Switches the IR LED from pin D6.",
    pick("onsemi PN2222ATA", 0.32, [V("Mouser", "$0.32", mz("PN2222ATA")), V("DigiKey", "listed", dk("PN2222ATA"), False)]), SAME)
add(G, "Green LED, 525 nm", 2, "Chlorine module light source, near the DPD color peak.",
    pick("Kingbright WP7113ZGC", 0.69, [V("Mouser", "$0.69", mz("WP7113ZGC")), V("DigiKey", "listed", dk("WP7113ZGC"), False)]), SAME)
add(G, "UV LED, 395 nm", 4, "Nile Red excitation, 3 in the ring + spare. Rated 15 mA.",
    pick("Bivar UV5TZ-395-15", 2.22, [V("Mouser", "$2.22", mz("UV5TZ-395-15")), V("DigiKey", "listed", dk("UV5TZ-395-15"), False)]),
    pick("Generic 395 nm 5 mm UV LED", 0.15, [V("Amazon", "~$7 for 50", az("395nm 5mm UV LED"), False), V("AliExpress", "~$4 for 50", "", False)],
         "Performance: wavelength spread 390–410 nm and unknown output, so stain brightness varies LED to LED. Durability: shorter life. Warranty and support: none. Compatibility risk: medium; classifier must be retrained if LEDs change."))
add(G, "Blue LED, 465 nm", 4, "Second Nile Red excitation color, 3 in the ring + spare.",
    pick("Kingbright WP7113QBC/D", 0.44, [V("Mouser", "$0.44", mz("WP7113QBC/D")), V("DigiKey", "listed", dk("WP7113QBC/D"), False)]), SAME)
add(G, "White LED", 4, "Polarized white photo, 3 in the ring + spare.",
    pick("Any 5 mm white LED (e.g. Kingbright white)", 0.40, [V("Mouser", "~$0.30–0.50", mz("5mm white LED kingbright"), False), V("Amazon", "~$6 for 50", az("5mm white LED"), False)]), SAME)
add(G, "Low-side driver", 3, "Sinks current for pumps and LED rings from the Nano's 3.3 V pins. Two used, one spare.",
    pick("ULN2803A, DIP-18", 3.95, [V("Adafruit #970", "$3.95", "https://www.adafruit.com/product/970"), V("Mouser (ST)", "$2.27, out of stock until Nov 27", mz("ULN2803A"))]), SAME,
    flag="At 3.3 V input a ULN2803A channel only switches about 300 mA reliably. Fine for pumps (200–300 mA) and LEDs; too weak for pinch valves.")
add(G, "Valve MOSFET + flyback diode (List A only)", 3, "Switches each 8 W pinch valve, which the ULN2803A can't. Diode clamps the coil kickback.",
    pick("Infineon IRLZ44NPBF + 1N5819 + 100 Ω gate / 100 kΩ pulldown", 2.20, [V("Mouser", "$1.80 + $0.32", mz("IRLZ44NPBF")), V("Adafruit #355 (IRLB8721)", "$2.25, out of stock", "https://www.adafruit.com/product/355")]),
    pick("Not needed in List B (no valves)", 0.0, [], "List B removes the valves, so no MOSFETs are needed."),
    dep="Only needed with List A pinch valves.")
add(G, "Single-board computer", 1, "Runs the camera, the classifier, logging, the schedule and the display.",
    pick("Raspberry Pi Zero 2 W", 17.25, [V("PiShop.us", "$17.25, limit 1", "https://www.pishop.us/product/raspberry-pi-zero-2-w/"), V("Adafruit", "$19.05, out of stock", "https://www.adafruit.com/product/5291"), V("SparkFun", "$19.00, out of stock", "https://www.sparkfun.com/raspberry-pi-zero-2-w.html")]), SAME,
    flag="Supply is tight: Adafruit and SparkFun are out of stock and Mouser shows a 52-week lead time. Buy one now; Micro Center Houston is worth a call.")
add(G, "microSD card", 1, "Holds Raspberry Pi OS, the code and the photos.",
    pick("SanDisk 32 GB A1 microSDHC", 8.00, [V("Amazon", "~$7–9", az("SanDisk 32GB microSD A1"), False), V("Micro Center", "~$6–9", "", False)]), SAME)
add(G, "Camera", 1, "Photographs the membrane under UV, blue and polarized white light.",
    pick("Arducam 12MP IMX477 Mini HQ, M12 mount (RobotShop RB-Adu-210), 3.9 mm lens, 15→22-pin cable included", 76.99, [V("RobotShop", "$76.99", "https://www.robotshop.com/products/arducam-12mp-imx477-mini-high-quality-camera-module-raspberry-pi"), V("Arducam store", "price not shown", "https://www.arducam.com/product/arducam-12mp-imx477-mini-high-quality-camera-module-for-raspberry-pi/", False)]),
    pick("Raspberry Pi Camera Module v2 (IMX219) + Pi Zero 22→15-pin cable", 21.50, [V("PiShop.us", "$16.50", "https://www.pishop.us/product/raspberry-pi-camera-module-v2/"), V("Adafruit #3099", "$29.95, out of stock", "https://www.adafruit.com/product/3099"), V("SparkFun", "$48.00, backorder", "https://www.sparkfun.com/raspberry-pi-camera-module-v2.html")],
         "Performance: 1.12 µm pixels collect less light, so dim plastics (PVC, PP) are harder to see. Durability: the glued lens must be turned out for close focus and can crack. Warranty and support: official Raspberry Pi part, good. Compatibility: needs the separate Pi Zero cable (~$5)."),
    flag="Arducam B0240 (in the earlier list) is CS-mount with a 6 mm lens and can't focus at 1 cm. Do not buy it; use the M12 version.")
add(G, "M12 macro lens", 1, "Short-focus lens so the camera can focus about 1 cm from the membrane.",
    pick("Arducam M12 macro / short-focus lens", 18.00, [V("Arducam", "~$15–25", "https://www.arducam.com", False), V("Amazon", "~$15–25", az("Arducam M12 macro lens"), False)]),
    pick("Not needed with Pi Camera v2 (turn the stock lens out)", 0.0, [], "Uses the stock lens, so image sharpness at the edges is lower."))
add(G, "530 nm longpass filter", 1, "Blocks the UV and blue excitation light so the camera only sees the orange-red Nile Red glow.",
    pick("Thorlabs FGL530, Ø25 mm colored glass", 85.00, [V("Thorlabs", "~$80–90, page blocks checks", "https://www.thorlabs.com/thorproduct.cfm?partnumber=FGL530", False), V("eBay (used)", "varies", "https://www.ebay.com", False)]),
    pick("Orange lighting gel (Rosco/Lee) or a Hoya orange glass camera filter", 8.00, [V("Amazon", "~$8 gel sheet / ~$20–30 Hoya", az("orange gel filter sheet"), False), V("Rosco", "swatch books often free", "https://us.rosco.com", False)],
         "Performance: gel leaks some blue and can glow under UV, raising the background. Durability: gel fades with UV over months. Warranty: none needed. Compatibility risk: low; test blanks first, then upgrade to Hoya glass, then Thorlabs."))
add(G, "Linear polarizer film", 1, "One piece over the white LEDs and one in front of the camera, turned 90°.",
    pick("Linear polarizing film sheet", 10.00, [V("Amazon", "~$8–12", az("linear polarizing film sheet"), False), V("Edmund Optics", "~$20+", "https://www.edmundoptics.com", False)]), SAME)
add(G, "Display", 1, "Shows health score, liters and the weakest module on the front of the box.",
    pick("Adafruit 1.3\" 128×64 OLED #938 (SSD1306, I²C)", 19.95, [V("Adafruit", "$19.95", "https://www.adafruit.com/product/938"), V("DigiKey", "listed", dk("Adafruit 938"), False)]),
    pick("Generic 1.3\" SH1106 I²C OLED, or no display (results on a laptop)", 8.00, [V("Amazon", "~$7–9", az("1.3 inch OLED SH1106 I2C"), False), V("AliExpress", "~$4", "", False)],
         "Performance: same look. Durability: OLEDs fade faster on cheap panels. Warranty/support: none. Compatibility: SH1106 needs a different driver in luma.oled than SSD1306."))

G = "2. Fluidics"
add(G, "Peristaltic pumps", 0, "Move water, dye and reagent. A stopped peristaltic pump seals its line. Sample pumps need about 20–50 mL/min; dye and reagent pumps must be low-flow (10 mL/min or less) so a 0.15–0.2 mL dose is accurate.",
    pick("Kamoer NKP (low-flow, dye + reagent) ×2 and Kamoer NKCP-S08 (sample) ×1", 28.00, [V("Kamoer store / Amazon", "~$20–40 each", az("Kamoer NKP 12V peristaltic pump"), False), V("Adafruit #1150 (12 V, 100 mL/min, 2×4 mm tube)", "$24.95", "https://www.adafruit.com/product/1150")], qty=3),
    pick("Generic 12 V peristaltic dosing pumps ×6 (2 must be low-flow)", 10.00, [V("Amazon", "~$8–12 each", az("12V peristaltic dosing pump low flow"), False), V("AliExpress", "~$5–8 each", "", False)],
         "Performance: flow drifts as the tube wears; recalibrate weekly. Durability: shorter tube and motor life. Warranty/support: none, no datasheet. Compatibility risk: medium; tube size varies, so buy all six from one listing.", qty=6),
    flag="Draw: 200–300 mA each at 12 V (Adafruit spec). ULN2803A handles this at 3.3 V logic.")
add(G, "Pinch valves V0, V1, V2 (List A only)", 3, "Pick the water path without touching the liquid. 8 W each, rated for continuous duty.",
    pick("Cole-Parmer solenoid pinch valve, 3-way, 1/16\" ID × 1/8\" OD tube, 12 VDC (48524-93)", 480.00, [V("John Morris (NZ)", "NZ$943 incl. GST (≈ US$480 before tax, converted)", "https://www.johnmorrisgroup.co.nz/5030202gp-cole-parmer-solenoid-pinch-valve-3-way-116-to-18-tube-id-15-psi-max-nc-no-12vdc"), V("Cole-Parmer US", "call for price", "https://www.coleparmer.com", False)]),
    pick("No valves (List B: each line gets its own pump)", 0.0, [], "Performance: needs a salt carryover test and a 1-hour leak test. Durability: more pumps to maintain. Compatibility risk: low; it's a design change, not a part swap."),
    flag="Each valve draws 0.67 A and makes 8 W of heat. Two valves stay on for the 40-minute SAMPLE phase, which is 16 W inside a small printed box. Mount valves outside the shell or add a fan and vents.")
add(G, "Silicone tubing", 1, "Platinum-cured silicone, 2 mm ID × 4 mm OD to match most small pumps. DMSO-safe.",
    pick("Platinum-cured silicone tubing, 2 × 4 mm, 5 m", 14.00, [V("Amazon", "~$12–16", az("platinum cured silicone tubing 2mm ID 4mm OD"), False), V("McMaster-Carr", "~$2–3 per ft", "https://www.mcmaster.com", False)]), SAME,
    flag="List A pinch valves take 1/16\" ID × 1/8\" OD tube. Add 3/32\" to 1/16\" reducer barbs at each valve.")
add(G, "Barbed fittings", 1, "Tees, straights and reducers in polypropylene (PP holds up to DMSO). Use 3/32\" (2.4 mm) barbs for 2 mm ID tube.",
    pick("PP barbed connector kit, 3/32\" and 1/16\"", 12.00, [V("Amazon", "~$10–14", az("polypropylene barbed connector kit 3/32"), False), V("Cole-Parmer", "~$10 per pack of 25", "https://www.coleparmer.com", False)]), SAME)
add(G, "Bottle caps with tubing ports", 1, "Dye, reagent, waste and before-jug caps need sealed tubing ports and a small vent, or the pumps pull a vacuum.",
    pick("GL45 2-port cap (waste) + drilled PP caps with PP bulkhead barbs", 20.00, [V("Amazon", "~$15–25", az("GL45 cap 2 port tubing"), False), V("Cole-Parmer", "~$20–30", "https://www.coleparmer.com", False)]), SAME,
    flag="New item. It was missing from the earlier list.")
add(G, "Bottles", 1, "30 mL amber glass (dye), 15–30 mL amber glass (DPD reagent), 100 mL GL45 glass (waste), 2 L HDPE (before jug).",
    pick("Amber glass 30 mL ×2, GL45 100 mL ×1, 2 L HDPE ×1", 30.00, [V("Amazon", "~$25–35 total", az("30ml amber glass bottle"), False), V("Uline / Fisher", "similar", "", False)]), SAME)
add(G, "Waste float switch", 1, "Stops the dye steps when the waste bottle is full (input on D10).",
    pick("Small vertical PP reed float switch", 3.00, [V("Amazon", "~$6 for 2", az("mini vertical float switch"), False), V("AliExpress", "~$2", "", False)]), SAME)
add(G, "Leak sensor", 1, "Water pad under the unit; any wetness stops all pumps.",
    pick("Water leak sensor pad", 3.00, [V("Amazon", "~$6 for 3", az("water leak sensor module"), False), V("AliExpress", "~$1", "", False)]), SAME)
add(G, "Pitcher bulkhead + check valves", 1, "Bulkhead into the pitcher's lower chamber; inline check valves stop back-flow into the filter.",
    pick("PP bulkhead barb + 2 inline check valves", 12.00, [V("Amazon", "~$10–14", az("plastic bulkhead fitting barb"), False), V("McMaster-Carr", "~$5–10 each", "https://www.mcmaster.com", False)]), SAME)
add(G, "Membranes", 1, "13 mm black polycarbonate track-etched, 10 µm pores. Catch particles for imaging.",
    pick("Sterlitech PCTE 10 µm 13 mm, pack of 100 (confirm black, PCTB series)", 109.99, [V("Zoro", "$109.99 (color not stated)", "https://zoro.com/sterlitech-polycarbonate-pcte-membrane-filters-100-micron-13mm-pk100-pct10013100/i/G1869066"), V("Sterlitech / Thomas Sci", "page blocks checks", "https://www.sterlitech.com", False)]),
    pick("Sterlitech sample pack (ask), or white PCTE", 0.0, [V("Sterlitech", "free/low cost on request", "https://www.sterlitech.com", False), V("Zoro", "white PCTE ~$110/100", "", False)],
         "Performance: white membranes glow and scatter, raising the background. Sample packs may not include 13 mm 10 µm black. Compatibility risk: low."),
    flag="10% DMSO touches the polycarbonate membrane for 10 minutes. Pure DMSO attacks polycarbonate; check a membrane under the camera after one stain.")
add(G, "Membrane support screen", 1, "Holds the 13 mm membrane flat under suction.",
    pick("316 stainless mesh disc, 100 mesh, cut to 13 mm", 8.00, [V("Amazon", "~$8 sheet", az("316 stainless steel mesh 100 mesh"), False), V("McMaster-Carr", "~$10–15", "https://www.mcmaster.com", False)]), SAME,
    flag="New item. It was missing from the earlier list.")
add(G, "Windows and seals", 1, "Microscope slides for the Stage 1 and chlorine cells, #1.5 Ø15 mm coverslips and EPDM O-rings for the microplastic cell, epoxy for non-DMSO joints.",
    pick("Slides + Ø15 mm coverslips + EPDM O-ring kit + 2-part epoxy", 33.00, [V("Amazon", "~$30–35 total", az("15mm round coverslip 1.5"), False), V("Fisher / VWR", "similar", "", False)]), SAME)

G = "3. Power, wiring and protection"
add(G, "12 V power supply", 1, "Feeds pumps, valves, LED rings and the 5 V buck. List A peak ≈ 2 A (two valves + a pump + Pi); List B peak ≈ 1 A.",
    pick("List A: 12 V 3 A (36 W) supply, e.g. Mean Well GST36A12 or a ≥45 W USB-C PD charger listing 12 V 3 A + Adafruit #5807", 22.00, [V("Mouser (GST25A12 12 V 2.08 A, for List B)", "$14.30", mz("GST25A12-P1J")), V("Adafruit #5807 PD trigger", "$5.95", "https://www.adafruit.com/product/5807")]),
    pick("List B: Mean Well GST25A12-P1J 12 V 2.08 A, or a generic 12 V 2 A adapter", 14.30, [V("Mouser", "$14.30", mz("GST25A12-P1J")), V("Amazon (generic)", "~$8–10", az("12V 2A power adapter UL"), False)],
         "Performance: generic adapters have more ripple. Durability and safety: pick UL-listed only. Warranty: Mean Well 3 years, generic usually none."),
    flag="A 30 W USB-C charger is not enough for List A (12 V × 2.5 A max). Check the charger label lists 12 V at 3 A.")
add(G, "5 V regulator", 1, "Makes 5 V for the Pi Zero (up to ~0.6 A) and through it the Nano.",
    pick("Pololu D24V22F5 (5 V 2.5 A)", 26.95, [V("Pololu", "$26.95", "https://www.pololu.com/product/2858"), V("DigiKey", "listed", dk("D24V22F5"), False)]),
    pick("Pololu D24V10F5 (5 V 1 A), or an LM2596 module", 13.95, [V("Pololu D24V10F5", "$13.95", "https://www.pololu.com/product/2831"), V("Amazon LM2596", "~$2–3 each", az("LM2596 buck converter module"), False)],
         "D24V10F5: same quality, 1 A is enough for the Pi Zero 2 W with margin. LM2596: 150 kHz ripple near the analog parts, trimmer drifts, frequent fake chips, no warranty; add the LC filter and set 5.1 V before connecting."))
add(G, "Input protection and switch", 1, "Inline fuse (3 A List A / 2 A List B), reverse-polarity Schottky, panel DC jack, rocker switch.",
    pick("Fuse holder + fuses, 1N5822, 5.5×2.1 mm panel jack, rocker switch", 10.00, [V("Mouser", "~$8–12 total", mz("1N5822"), False), V("Amazon", "~$10–15 total", az("5.5x2.1 panel jack rocker switch"), False)]), SAME,
    flag="New items. They were missing from the earlier list.")
add(G, "Analog supply filter", 1, "10 µH inductor + 100 µF cap so switching noise stays off the sensor amplifiers.",
    pick("10 µH through-hole inductor + 100 µF 25 V cap", 1.50, [V("Mouser", "~$1–2", mz("10uH inductor through hole"), False), V("DigiKey", "~$1–2", dk("10uH inductor through hole"), False)]), SAME)
add(G, "Resistors", 1, "Stage 1 values, plus one resistor per imaging LED from 12 V: UV 560 Ω (≈14 mA), blue, white and green 470 Ω (≈17 mA), ½ W.",
    pick("1% metal film kit + 560 Ω ×4 and 470 Ω ×10, ½ W", 15.00, [V("Amazon", "~$12 kit + ~$3", az("1% metal film resistor kit"), False), V("Mouser", "~$0.10 each", mz("470 ohm 1/2W metal film"), False)]), SAME,
    flag="Changed from the earlier '3 LEDs in series + 100–150 Ω' plan. 3 × 3.2–3.3 V + the driver's ~0.8 V drop leaves almost nothing of 12 V, so strings would go dim or dark.")
add(G, "Capacitors", 1, "100 nF ×4, 10 µF ×3, 100 µF ×2, 47 pF C0G ×4, 10 pF C0G ×3.",
    pick("Ceramic + electrolytic assortment kits", 19.00, [V("Amazon", "~$9–10 each kit", az("ceramic capacitor kit"), False), V("Mouser", "~$0.10–0.30 each", "", False)]), SAME)
add(G, "Board and connectors", 1, "Perfboard, female headers (so the Nano and boards come off), 12+ two-pin screw terminals, DIP-18 sockets.",
    pick("Perfboard pack, header strips, screw terminals, 2 DIP-18 sockets", 26.00, [V("Amazon", "~$25 total", az("perfboard female header screw terminal kit"), False), V("Adafruit", "~$30 total", "https://www.adafruit.com", False)]), SAME)
add(G, "Wire and cables", 1, "22 AWG for 12 V loads, 26 AWG for signals, heat-shrink, USB-C data cable (programming), micro-USB OTG to USB-C (Pi to Nano), Pi Zero camera cable if not included.",
    pick("Hookup wire kit, heat-shrink, USB-C data cable, OTG cable", 32.00, [V("Amazon", "~$30–35 total", az("22 AWG stranded hookup wire kit"), False), V("Micro Center", "similar", "", False)]), SAME)
add(G, "Cooling (List A only)", 1, "40 mm 12 V fan and vents for the 16 W of valve heat.",
    pick("40 mm 12 V fan", 6.00, [V("Amazon", "~$5–8", az("40mm 12V fan"), False), V("Mouser", "~$6–10", "", False)]),
    pick("Not needed in List B", 0.0, [], "No valves, so little heat."))

G = "4. Mechanical"
add(G, "3D-printing filament", 1, "Black PETG for the holder, base, flow cells and shell (~400 g). Keep pure DMSO in glass, silicone and PP only; PETG resistance to DMSO is limited.",
    pick("Black PETG, 1 kg", 20.00, [V("Amazon", "~$18–22", az("black PETG filament 1kg"), False), V("Micro Center", "~$18–25", "", False)]), SAME)
add(G, "Fasteners", 1, "M3 heat-set inserts + M3×8 screws (shell), M2.5×12 standoffs (Pi), pump mount screws, rubber feet, zip ties.",
    pick("M3 insert kit, M2.5 standoff kit, feet, zip ties", 30.00, [V("Amazon", "~$25–30 total", az("M3 heat set insert kit"), False), V("McMaster-Carr", "~$30–40", "https://www.mcmaster.com", False)]), SAME)

G = "5. Chemicals and reagents"
add(G, "Nile Red", 1, "Fluorescent dye for plastics. Whole project needs a few mg. Store the solid at −20 °C; dissolves in DMSO up to about 1 mg/mL.",
    pick("Sigma-Aldrich 72485, 100 mg (for microscopy)", 144.00, [V("Sigma-Aldrich", "$144", "https://www.sigmaaldrich.com/US/en/product/sigma/72485"), V("TCI N0659 500 mg", "$164", "https://www.tcichemicals.com/US/en/p/N0659")]),
    pick("Cayman Chemical 30787, 250 mg", 75.00, [V("Cayman Chemical", "$75", "https://www.caymanchem.com/product/30787/nile-red"), V("CP Lab Safety (TCI 500 mg)", "$248.46", "https://www.cplabsafety.com/nile-red-500mg-each/spc-tci-n0659-500mg")],
         "Performance: same compound; grade differs (Sigma's is sold for microscopy). Support: both supply SDS and CoA. Compatibility risk: low. Needs a school or lab account."),
    uni="sponsor", flag="Weighing 10–25 mg needs a milligram balance. Make one stock (≈0.5 mg/mL in DMSO), dilute to 100 µg/mL, and use that one batch all project.")
add(G, "DMSO", 1, "Dye carrier, ≥99.9%. Penetrates skin and nitrile gloves.",
    pick("ACS reagent grade, 100 mL glass", 25.00, [V("Fisher / Sigma", "~$20–35, account needed", "https://www.fishersci.com", False), V("Amazon (99.9%)", "~$15", az("DMSO 99.9% glass bottle"), False)]),
    pick("99.9% DMSO, 100 mL, retail", 15.00, [V("Amazon", "~$15", az("DMSO 99.9% glass bottle"), False), V("Health stores", "~$15–20", "", False)],
         "Performance: purity claims unverified; water content varies. Warranty/support: no certificate of analysis. Compatibility risk: low for staining."), uni="sponsor")
add(G, "DPD total chlorine reagent", 1, "Turns water pink in proportion to total chlorine. Method range 0.02–2.00 mg/L at 10 mL and 1 inch; the 10 mm cell stretches that range.",
    pick("Hach 2105603, 10 mL powder pillows, pack of 300 (100-pack is 2105669)", 93.00, [V("USABlueBook", "$93 / 300", "https://www.usabluebook.com/hach-dpd-total-chlorine-reagent-powder-pillows-10-202509"), V("Hach", "contact for price", "https://www.hach.com/p-dpd-total-chlorine-reagent-powder-pillows/2105669", False)]), SAME,
    flag="Dissolved DPD goes bad fast. Bench-test reagent life first. Upgrade path for automation: Hach CL17 total chlorine reagent set 2557000 (liquid buffer + indicator, made for online analyzers), price on request; needs a second reagent pump.")
add(G, "Lab basics", 1, "Acetone (one staining comparison), distilled water, plain bleach (chlorine standards), 99% isopropyl alcohol (cleaning), table salt (carryover test).",
    pick("Hardware store / grocery", 25.00, [V("Hardware store", "~$8 acetone", "", False), V("Grocery / pharmacy", "~$15", "", False)]), SAME)

G = "6. Validation, calibration and safety"
add(G, "Filters under test", 1, "Two cartridge types, three each, aged to 125% of rated life.",
    pick("e.g. Brita Standard pitcher + filters (151 L rated) and LifeStraw Home pitcher + filters", 120.00, [V("Target / Walmart", "~$45 Brita, ~$75 LifeStraw", "", False), V("Amazon", "similar", az("Brita Standard pitcher"), False)]), SAME)
add(G, "Particle and plastic references", 1, "Kaolin (aging batches), PE/PET/PVC/PP ground from known items and sieved to 50–300 µm, false-positive set (cotton, cellulose, chitin).",
    pick("Kaolin 500 g, 300 µm + 50 µm test sieves, cellulose + chitin powders", 55.00, [V("Amazon", "~$50–60 total", az("stainless steel test sieve 300 micron"), False), V("Fisher", "higher", "", False)]), SAME)
add(G, "Measuring tools", 1, "0.1 g kitchen scale (pump calibration), 100 mL graduated cylinder, 1 mL syringes, stage micrometer (µm per pixel), chlorine test strips (0–10 ppm).",
    pick("Scale, cylinder, syringes, micrometer, strips", 47.00, [V("Amazon", "~$45–50 total", az("digital scale 0.1g 500g"), False), V("Fisher", "higher", "", False)]), SAME)
add(G, "Borrowed lab gear", 1, "Milligram balance, 50/100 mL volumetric flasks, 100–1000 µL micropipette, turbidimeter, Hach pocket colorimeter, FTIR time.",
    pick("Borrow (school chemistry, mentor, or university lab)", 0.0, [V("School lab", "free", "", False), V("UT Austin TMI FTIR", "$89/h external", "https://tmi.utexas.edu/facilities/instrumentation/infrared-spectrometer-infinity-gold-ftir")]), SAME, uni="fee")
add(G, "Safety gear", 1, "DMSO passes through nitrile in minutes. Butyl gloves for refills; splash goggles; apron; labeled waste container; SDS binder.",
    pick("Butyl rubber gloves + splash goggles + apron + waste bottle", 45.00, [V("Amazon", "~$40–50 total", az("butyl rubber gloves chemical"), False), V("Fisher", "higher", "", False)]),
    pick("Double nitrile gloves changed right after any splash + goggles", 20.00, [V("Amazon", "~$20", az("nitrile gloves"), False), V("Pharmacy", "~$15", "", False)],
         "Protection: nitrile only buys seconds to minutes against DMSO. Fine for careful small refills, not for spills."))
add(G, "Tools (skip what you own)", 1, "Multimeter, soldering iron + solder + flux, fine tweezers, calipers, drill + small bits, access to a 3D printer.",
    pick("Basic electronics tool set", 80.00, [V("Amazon", "~$70–90", az("digital multimeter"), False), V("Harbor Freight / Micro Center", "~$60–80", "", False)]), SAME)

G = "7. Software and firmware (all free)"
add(G, "Arduino side", 1, "Arduino IDE 2.x; 'Arduino ESP32 Boards' core (for Nano ESP32, Pin Numbering 'By Arduino pin'); Adafruit ADS1X15 + Adafruit BusIO libraries; Stage 1 CSV firmware (in HANDOFF).",
    pick("Free downloads", 0.0, [V("arduino.cc", "free", "https://www.arduino.cc/en/software"), V("GitHub (Adafruit)", "free", "https://github.com/adafruit/Adafruit_ADS1X15")]), SAME,
    flag="Still to write: device firmware that parses the CMD protocol, times pumps, and enforces the interlocks (no readings while loads are on; waste-full and leak stop).")
add(G, "Pi side", 1, "Raspberry Pi Imager; Raspberry Pi OS Lite 64-bit; python3-picamera2, python3-opencv, numpy, scikit-learn, joblib, pyserial, luma.oled; mp.py classifier (in HANDOFF). Add dtoverlay=imx477 in config.txt for the Arducam if it isn't auto-detected.",
    pick("Free downloads", 0.0, [V("raspberrypi.com", "free", "https://www.raspberrypi.com/software/"), V("PyPI / apt", "free", "https://pypi.org")]), SAME,
    flag="Still to write: the Pi scheduler that runs the cycle, logs runs and exports the dashboard CSV.")
add(G, "Design and analysis", 1, "OpenSCAD (holder), a slicer (PrusaSlicer / Cura / Bambu Studio), OpenSpecy (free FTIR spectrum matching for plastics).",
    pick("Free downloads", 0.0, [V("openscad.org", "free", "https://openscad.org"), V("openanalysis.org (OpenSpecy)", "free", "https://www.openanalysis.org/openspecy/")]), SAME)
