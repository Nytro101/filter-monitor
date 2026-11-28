/* =====================================================================
   SHARED STATE
   ===================================================================== */
const S = {
  step: 0, usb: false, fault: 'none',
  rfA: 10000, rfB: 100000, rLed: 68, ieBin: 1100,
  ntu: 0.1, sampleKey: 'di', target: 'milky', room: 2, shieldOverride: 'auto', tape: false,
  benchDist: 150, benchAngle: 0, jit: { t: 1, s: 1 }, ledOn: false, ledHeat: 0,
  showINA: false, program: 'none', speed: 1, labels: false, beam: true, flow: true,
  sel: null, tab: 'guide', meter: null, lastI2C: 0, cuvSide: 12.5,
  ot: { test: 'pv', red: 0, blk: 1, done: {} }, ticks: {}
};
