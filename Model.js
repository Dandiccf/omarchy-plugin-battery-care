// Battery state numbers are UPower's documented DeviceState enum.
function duration(seconds, i18n) {
  function number(value) { return i18n ? i18n.formatNumber(value) : String(value) }
  if (!(seconds > 0)) return "—"
  var minutes = Math.max(1, Math.round(seconds / 60))
  return minutes >= 60 ? number(Math.floor(minutes / 60)) + "h " + number(minutes % 60) + "m" : number(minutes) + "m"
}
function percent(value, i18n) { return typeof value === "number" && isFinite(value) ? (i18n ? i18n.formatNumber(Math.round(value)) : Math.round(value)) + "%" : "—" }
function limitLabel(b, strings) { return b.end != null ? (strings ? strings.t("%1% limit").replace("%1", b.end) : b.end + "% limit") : (strings ? strings.t("Protect battery") : "Protect battery") }
function protectionAction(b) { return b.enabled === true ? "off" : "protect" }
function fullChargeActive(b) { return b.mode === "full" && b.enabled === false }
function fullChargeAction(b) { return fullChargeActive(b) ? "protect" : "full" }
function nextControl(index, delta, enabled, active) {
  if (!enabled.length) return -1
  if (!active) return enabled[0]
  var position = enabled.indexOf(index)
  if (position < 0) return enabled[0]
  return enabled[Math.max(0, Math.min(enabled.length - 1, position + delta))]
}
function holding(b, onBattery) {
  return !onBattery && b.enabled === true && !b.mismatch && (b.state === 4 || b.state === 5)
}
function status(b, onBattery, strings) {
  function t(key) { return strings ? strings.t(key) : key }
  if (!b || !b.key) return t("Reading battery…")
  if (b.mismatch) return t("Charge setting mismatch")
  if (draining(b, onBattery)) return t("Plugged in · battery draining")
  if (b.state === 2) return t("On battery")
  if (holding(b, onBattery)) return t("Plugged in · charge paused")
  if (b.state === 1) return b.enabled ? t("Charging · protection on") : t("Charging to full")
  if (b.state === 4 && b.percentage >= 99) return t("Fully charged")
  if (b.state === 3) return t("Empty")
  if (b.state === 5) return onBattery ? t("Charging paused") : t("Plugged in · charge paused")
  if (b.state === 6) return t("Discharge pending")
  return onBattery ? t("On battery") : t("Plugged in · idle")
}
function explanation(b, onBattery, strings) {
  function t(key) { return strings ? strings.t(key) : key }
  if (!b || !b.key) return t("Reading battery information…")
  if (!b.supported) return t("Charge controls are not available for this battery. Monitoring still works.")
  if (b.mismatch) return t("The hardware limit differs from UPower. Another battery manager may be changing it.")
  if (b.mode === "full" && !b.enabled) return t("Full charge for this session. Protection returns after unplugging (checked every 15 seconds), or at the next login after a reboot.")
  if (b.mode === "off" && !b.enabled) return t("Protection is off. Charging to 100% is allowed until you turn the limit on again.")
  if (b.enabled) {
    var text = b.end != null ? t("Stops charging at %1%.").replace("%1", b.end) : t("Uses the battery’s firmware charge limit.")
    if (b.start != null && b.start > 0) text += " " + t("Resumes below %1%.").replace("%1", b.start)
    if (b.end != null && b.percentage > b.end) text += t(" It will not actively drain the battery.")
    return text
  }
  return b.end != null ? t("Protection is off. The available %1% preset is not active.").replace("%1", b.end) : t("Protection is off. Enable protection to use the firmware limit.")
}
// Net battery power measured from stored-energy changes, for firmware that reports
// 0 W. Readings span at least 30 s and at most 5 min; positive means charging.
var FLOW_MIN = 30000
var FLOW_MAX = 300000
// The firmware reports stored energy in coarse steps (10 mWh on ThinkPads): one step
// over 30 seconds already reads as 1.2 W. A charger warning needs a longer window.
var DRAIN_MIN = 180000
function trackEnergy(history, batteries, now) {
  var next = {}, flows = {}, drains = {}
  ;(batteries || []).forEach(function(b) {
    if (!b.key || typeof b.energy !== "number" || !isFinite(b.energy)) return
    var readings = ((history || {})[b.key] || []).filter(function(r) { return r.time < now && now - r.time <= FLOW_MAX })
    var base = null
    readings.forEach(function(r) { if (now - r.time >= FLOW_MIN) base = r })
    readings.push({ time: now, energy: b.energy })
    next[b.key] = readings
    if (base) flows[b.key] = (b.energy - base.energy) * 3600000 / (now - base.time)
    var oldest = readings[0]
    if (now - oldest.time >= DRAIN_MIN) drains[b.key] = (b.energy - oldest.energy) * 3600000 / (now - oldest.time)
  })
  return { history: next, flows: flows, drains: drains }
}
// A charger that cannot cover the load: plugged in, yet the battery loses energy,
// reported by the firmware or measured over at least DRAIN_MIN.
function draining(b, onBattery) {
  if (onBattery || !b) return false
  return (b.state === 2 && b.rate > 1) || (typeof b.drain === "number" && b.drain < -1)
}
function flowLabel(b, onBattery, strings) {
  function t(key) { return strings ? strings.t(key) : key }
  if (onBattery && b.state === 2) return t("From battery")
  if (draining(b, onBattery)) return t("Battery drain")
  if (b.state === 1) return t("Into battery")
  return t("Power flow")
}
function flowValue(b, i18n) {
  function number(value) { return i18n ? i18n.formatNumber(value, 1) : value.toFixed(1) }
  var measured = typeof b.flow === "number" && isFinite(b.flow) ? Math.abs(b.flow) : null
  if (b.rate > 0) return number(b.rate) + " W"
  if (measured !== null && measured >= 0.5) return "≈ " + number(measured) + " W"
  return b.rate != null ? number(b.rate) + " W" : "—"
}
// Time until charging stops: at the active limit, otherwise UPower's time to full.
function timeToStop(b) {
  if (!b || b.state !== 1) return 0
  if (!(b.enabled === true && b.end != null && b.end < 100)) return b.timeToFull > 0 ? b.timeToFull : 0
  var rate = b.rate > 0 ? b.rate : (b.flow > 0.5 ? b.flow : 0)
  if (!(rate > 0 && b.full > 0 && typeof b.energy === "number")) return 0
  var remaining = b.full * b.end / 100 - b.energy
  return remaining > 0 ? remaining / rate * 3600 : 0
}
function stopLabel(b, strings) {
  var limited = b && b.enabled === true && b.end != null && b.end < 100
  if (!limited) return strings ? strings.t("Time to full") : "Time to full"
  return (strings ? strings.t("Time to %1%") : "Time to %1%").replace("%1", b.end)
}
// Charger input: battery net power plus laptop use, over typical conversion losses.
var CONVERSION = 0.92
function netFlow(b) {
  if (b.state === 1 && b.rate > 0) return b.rate
  if (b.state === 2 && b.rate > 0) return -b.rate
  return typeof b.flow === "number" && isFinite(b.flow) ? b.flow : 0
}
function watts(value, i18n) { return (i18n ? i18n.formatNumber(value, 1) : value.toFixed(1)) + " W" }
// On battery, use is the measured discharge; on AC it is the learned estimate.
function laptopValue(b, onBattery, estimate, i18n) {
  if (onBattery) return b.state === 2 && b.rate > 0 ? watts(b.rate, i18n) : "—"
  return typeof estimate === "number" && isFinite(estimate) ? "≈ " + watts(estimate, i18n) : "—"
}
function chargerValue(b, onBattery, estimate, strings) {
  if (onBattery) return strings ? strings.t("Not connected") : "Not connected"
  if (!(typeof estimate === "number" && isFinite(estimate))) return "—"
  return "≈ " + watts(Math.max(0, (estimate + netFlow(b)) / CONVERSION), strings)
}
function batteryIcon(b, onBattery) {
  var icons = ["󰁺", "󰁻", "󰁼", "󰁽", "󰁾", "󰁿", "󰂀", "󰂁", "󰂂", "󰁹"]
  if (b.state === 1 && !onBattery) return "󰂄"
  if (!onBattery) return "󰚥"
  return icons[Math.max(0, Math.min(9, Math.floor((b.percentage || 0) / 10)))]
}
function profileIcon(name) {
  return name === "power-saver" ? "󰌪" : name === "performance" ? "󰓅" : "󰊚"
}
function parseProfiles(raw) {
  var profiles = [], active = ""
  String(raw || "").split("\n").forEach(function(line) {
    var p = line.trim().split("\t")
    if (p[0]) { profiles.push(p[0]); if (p[1] === "1") active = p[0] }
  })
  return { profiles: profiles, activeProfile: active }
}
// The last suspend as Omarchy's sleep-stats hook records it in
// /run/omarchy/last-sleep (tab-separated key/value lines). Like Omarchy's own
// power panel, only a sleep on battery of at least 5 minutes counts: on
// external power the drain is not measurable. S0ix is the share of an s2idle
// suspend spent in the hardware's deepest sleep; below 80% the battery drains
// noticeably faster while the lid is closed.
function lastSleep(raw) {
  var info = {}
  String(raw || "").split("\n").forEach(function(line) {
    var i = line.indexOf("\t")
    if (i > 0) info[line.substring(0, i)] = line.substring(i + 1).trim()
  })
  function num(key) {
    if (!/^-?\d+(\.\d+)?$/.test(info[key] || "")) return null
    return Number(info[key])
  }
  var seconds = num("duration_s")
  if (info.ac_plugged !== "0" || seconds === null || seconds < 300) return null
  var s0ix = info.mode === "s2idle" ? num("s0ix_pct") : null
  return { at: num("timestamp"), seconds: seconds, mode: info.mode || "", used: num("delta_pct"),
           perHour: num("drain_pct_hr"), watts: num("drain_w"), s0ix: s0ix, lowS0ix: s0ix !== null && s0ix < 80 }
}
function sleepValue(s, i18n) {
  if (!s) return ""
  function n(v) { return i18n ? i18n.formatNumber(v, 1) : v.toFixed(1) }
  var parts = [duration(s.seconds, i18n)]
  if (s.used !== null) parts.push("−" + n(s.used) + "%")
  if (s.perHour !== null) parts.push(n(s.perHour) + "%/h")
  return parts.join(" · ")
}
// power-profiles-daemon's active profile from Quickshell's PowerProfile enum,
// passed in as {PowerSaver, Performance} so this stays testable outside QML.
function profileName(profile, enums) {
  var e = enums || {}
  if (profile === e.PowerSaver) return "power-saver"
  if (profile === e.Performance) return "performance"
  return "balanced"
}
if (typeof module !== "undefined") module.exports = { netFlow, laptopValue, chargerValue, timeToStop, stopLabel, trackEnergy, draining, flowLabel, flowValue, duration, percent, limitLabel, protectionAction, fullChargeActive, fullChargeAction, nextControl, holding, status, explanation, batteryIcon, profileIcon, parseProfiles, profileName, lastSleep, sleepValue }
