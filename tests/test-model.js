const assert = require('node:assert/strict')
const m = require('../Model.js')
const b = { key: 'BAT0', supported: true, enabled: false, percentage: 79, state: 5, end: 80, start: 75 }
assert.equal(m.holding(b, false), false)
assert.equal(m.status(b, false), 'Plugged in · charge paused')
assert.match(m.explanation(b, false), /not active/)
assert.equal(m.holding({...b, enabled: true}, false), true)
assert.equal(m.holding({...b, enabled: true}, true), false)
assert.equal(m.holding({...b, enabled: true, mismatch: true}, false), false)
assert.match(m.explanation({...b, enabled: true, percentage: 100}, false), /not actively drain/)
assert.match(m.explanation({...b, mode: 'full'}, false), /15 seconds/)
assert.equal(m.status({...b, state: 1, rate: 0}, false), 'Charging to full')
assert.equal(m.duration(0), '—')
assert.equal(m.duration(3660), '1h 1m')
assert.equal(m.percent(null), '—')
assert.equal(m.limitLabel({...b, end: null}), 'Protect battery')
assert.match(m.explanation({...b, supported: false}, false), /not available/)
assert.equal(m.protectionAction({...b, enabled: true}), 'off')
assert.equal(m.protectionAction({...b, enabled: false}), 'protect')
assert.match(m.explanation({...b, mode: 'off'}, false), /until you turn the limit on again/)
assert.equal(m.fullChargeActive({...b, mode: 'full', enabled: false}), true)
assert.equal(m.fullChargeAction({...b, mode: 'full', enabled: false}), 'protect')
assert.equal(m.fullChargeAction({...b, mode: 'protect', enabled: true}), 'full')
assert.equal(m.fullChargeActive({...b, mode: 'off', enabled: false}), false)
assert.equal(m.fullChargeActive({...b, mode: 'full', enabled: true}), false)
console.log('22 battery presentation regression checks passed')
assert.equal(m.status({...b, enabled: true, state: 3}, false), 'Empty')
assert.equal(m.holding({...b, enabled: true, state: 3}, false), false)
assert.equal(m.percent(NaN), '—')
assert.equal(m.percent(Infinity), '—')
assert.equal(m.nextControl(0, 1, [0, 2, 3], false), 0)
assert.equal(m.nextControl(0, 1, [0, 2, 3], true), 2)
assert.equal(m.nextControl(2, -1, [0, 2, 3], true), 0)
assert.equal(m.nextControl(3, 1, [0, 2, 3], true), 3)
assert.equal(m.nextControl(1, 1, [0, 2, 3], true), 0)
assert.equal(m.nextControl(0, 1, [], true), -1)
console.log('10 additional review regression assertions passed')
// Connecting AC while the battery is inside its protection band must be visible
// without implying that current is flowing into the battery.
const held = {...b, enabled: true, percentage: 77}
assert.equal(m.status(held, false), 'Plugged in · charge paused')
assert.equal(m.batteryIcon(held, false), '󰚥')
assert.equal(m.batteryIcon({...held, state: 1}, false), '󰂄')
assert.notEqual(m.batteryIcon({...held, state: 2}, true), '󰚥')
assert.equal(m.status({...held, state: 2}, true), 'On battery')
assert.equal(m.batteryIcon({...b, state: 4, percentage: 100}, false), '󰚥')
assert.match(m.explanation(held, false), /Stops charging at 80%.*Resumes below 75%/)
console.log('7 plugged-in presentation regression assertions passed')
{
  // Firmware reporting 0 W: net power comes from stored-energy changes.
  const bat = { key: 'BAT0', energy: 1.21, state: 1, rate: 0, percentage: 2, supported: true, enabled: true, end: 80, start: 75 }
  let t = m.trackEnergy({}, [bat], 0)
  assert.deepEqual(t.flows, {}, 'one reading is not a measurement')
  t = m.trackEnergy(t.history, [{ ...bat, energy: 1.18 }], 10000)
  assert.deepEqual(t.flows, {}, 'needs at least 30 seconds')
  t = m.trackEnergy(t.history, [{ ...bat, energy: 1.135 }], 30000)
  assert.ok(Math.abs(t.flows.BAT0 + 9) < 1e-9, String(t.flows.BAT0))
  assert.deepEqual(t.drains, {}, 'a charger warning needs three minutes')
  assert.equal(m.draining({ ...bat, flow: t.flows.BAT0 }, false), false, 'a short flow alone does not warn')
  // One 10 mWh firmware step looks like 1.2 W over 30 seconds, but not over three minutes.
  let q = m.trackEnergy({}, [{ ...bat, energy: 45.49 }], 0)
  for (let s = 30000; s <= 180000; s += 30000) q = m.trackEnergy(q.history, [{ ...bat, energy: s >= 180000 ? 45.48 : 45.49 }], s)
  assert.ok(q.flows.BAT0 < -1, 'the short display flow still sees the step')
  assert.equal(m.draining({ ...bat, flow: q.flows.BAT0, drain: q.drains.BAT0 }, false), false, 'a single energy step is not a weak charger')
  t = m.trackEnergy({ BAT0: [{ time: 0, energy: 1.2 }] }, [{ ...bat, energy: 1.155 }], 180000)
  assert.ok(Math.abs(t.drains.BAT0 + 0.9) < 1e-9, String(t.drains.BAT0))
  t = m.trackEnergy({ BAT0: [{ time: 0, energy: 1.2 }] }, [{ ...bat, energy: 1.155 - 0.405 }], 180000)
  const drained = { ...bat, flow: t.flows.BAT0, drain: t.drains.BAT0 }
  assert.equal(m.draining(drained, false), true)
  assert.equal(m.draining(drained, true), false, 'discharging on battery is normal')
  assert.equal(m.draining({ ...bat, drain: -0.5 }, false), false, 'small drift is ignored')
  assert.equal(m.draining({ ...bat, state: 2, rate: 5 }, false), true)
  assert.equal(m.status(drained, false), 'Plugged in · battery draining')
  assert.equal(m.flowLabel(drained, false), 'Battery drain')
  assert.equal(m.flowValue(drained), '≈ 9.0 W')
  assert.equal(m.flowLabel({ ...bat, rate: 37.2 }, false), 'Into battery')
  assert.equal(m.flowValue({ ...bat, rate: 37.2, flow: 36 }), '37.2 W', 'firmware rate wins')
  assert.equal(m.flowLabel({ ...bat, state: 2, rate: 12 }, true), 'From battery')
  assert.equal(m.flowValue({ ...bat, flow: 0.2 }), '0.0 W')
  assert.equal(m.flowValue({ key: 'x', rate: null }), '—')
  // Old readings expire, and the newest reading at least 30 s old is the base.
  t = m.trackEnergy({ BAT0: [{ time: 0, energy: 1 }, { time: 400000, energy: 2 }] }, [{ ...bat, energy: 2.5 }], 450000)
  assert.deepEqual(t.history.BAT0.map(r => r.time), [400000, 450000])
  assert.ok(Math.abs(t.flows.BAT0 - 36) < 1e-9)
  console.log('measured power-flow assertions passed')
}
{
  // Time to the active limit, from the firmware rate or the measured flow.
  const c = { key: 'BAT0', state: 1, enabled: true, end: 80, full: 58.5, energy: 3, rate: 36, timeToFull: 5100 }
  assert.ok(Math.abs(m.timeToStop(c) - (58.5 * 0.8 - 3) / 36 * 3600) < 1e-6)
  assert.equal(m.stopLabel(c), 'Time to 80%')
  assert.equal(m.duration(m.timeToStop(c)), '1h 13m')
  assert.ok(m.timeToStop({ ...c, rate: 0, flow: 30 }) > 0, 'measured flow fills a 0 W firmware rate')
  assert.equal(m.timeToStop({ ...c, rate: 0, flow: null }), 0)
  assert.equal(m.timeToStop({ ...c, energy: 50 }), 0, 'already above the limit')
  assert.equal(m.timeToStop({ ...c, enabled: false }), 5100, 'UPower estimate without a limit')
  assert.equal(m.stopLabel({ ...c, enabled: false }), 'Time to full')
  assert.equal(m.timeToStop({ ...c, state: 2 }), 0)
  console.log('time-to-limit assertions passed')
}
{
  // Charger input and laptop use: measured on battery, estimated on AC.
  const c = { key: 'BAT0', state: 1, rate: 38.3, flow: null }
  assert.equal(m.laptopValue(c, false, null), '—', 'unknown until learned')
  assert.equal(m.chargerValue(c, false, null), '—')
  assert.equal(m.laptopValue(c, false, 9), '≈ 9.0 W')
  assert.equal(m.chargerValue(c, false, 9), '≈ ' + ((38.3 + 9) / 0.92).toFixed(1) + ' W')
  assert.equal(m.chargerValue({ key: 'BAT0', state: 5, rate: 0 }, false, 9), '≈ 9.8 W', 'charge paused at the limit')
  assert.equal(m.chargerValue({ key: 'BAT0', state: 1, rate: 0, flow: -9 }, false, 12), '≈ 3.3 W', 'weak charger')
  assert.equal(m.chargerValue({ key: 'BAT0', state: 1, rate: 0, flow: -20 }, false, 12), '≈ 0.0 W', 'never negative')
  const d = { key: 'BAT0', state: 2, rate: 9.9 }
  assert.equal(m.laptopValue(d, true, 50), '9.9 W', 'measured on battery, not estimated')
  assert.equal(m.chargerValue(d, true, 50), 'Not connected')
  assert.equal(m.flowLabel(d, true), 'From battery')
  console.log('charger and laptop power assertions passed')
}

{
  const enums = { PowerSaver: 0, Balanced: 1, Performance: 2 }
  assert.equal(m.profileName(0, enums), 'power-saver')
  assert.equal(m.profileName(1, enums), 'balanced')
  assert.equal(m.profileName(2, enums), 'performance')
  assert.equal(m.profileName(undefined, enums), 'balanced')
  console.log('power profile name assertions passed')
}

{
  const rec = (o) => Object.entries(o).map(([k, v]) => k + '\t' + v).join('\n') + '\n'
  const base = { timestamp: 1797848477, mode: 's2idle', duration_s: 25920, ac_plugged: 0, delta_pct: 3.1, delta_wh: 1.8, drain_pct_hr: 0.4, drain_w: 0.3, s0ix_pct: 93 }
  const s = m.lastSleep(rec(base))
  assert.equal(s.seconds, 25920)
  assert.equal(s.used, 3.1)
  assert.equal(s.lowS0ix, false)
  assert.equal(m.sleepValue(s), '7h 12m · −3.1% · 0.4%/h')
  assert.equal(m.lastSleep(rec({ ...base, s0ix_pct: 42 })).lowS0ix, true, 'below 80% is shallow')
  assert.equal(m.lastSleep(rec({ ...base, s0ix_pct: '' })).s0ix, null, 'no S0ix reading')
  assert.equal(m.lastSleep(rec({ ...base, mode: 'deep', s0ix_pct: 0 })).lowS0ix, false, 'S0ix only applies to s2idle')
  assert.equal(m.lastSleep(rec({ ...base, ac_plugged: 1 })), null, 'plugged in: drain not measurable')
  assert.equal(m.lastSleep(rec({ ...base, duration_s: 120 })), null, 'shorter than 5 minutes')
  assert.equal(m.lastSleep(''), null)
  assert.equal(m.lastSleep('garbage'), null)
  assert.equal(m.sleepValue(m.lastSleep(rec({ ...base, drain_pct_hr: '', drain_w: '' }))), '7h 12m · −3.1%')
  assert.equal(m.sleepValue(null), '')
  console.log('last sleep assertions passed')
}
