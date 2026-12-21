# Release notes and future improvements

## Fixed in 0.8.2

- **Safer charger warning:** the once-per-10-minutes check no longer runs as a shell snippet that opened `charger-warning.lock` with a truncating, symlink-following redirect and `touch`ed a stamp file. `battery.py notify-charger` now keeps the stamp (`charger-warning.json`) and its lock (`notify-lock`) with the same verified, no-follow, no-clobber helpers as the recovery state, and starts `notify-send` without a shell. Symlinked, hard-linked, or foreign files are refused. The 0.6.1 files `charger-warning` and `charger-warning.lock` are no longer used and can be deleted.

## Fixed in 0.8.1

- The README no longer recommends copying Omarchy's sleep-stats hook into `/usr/lib/systemd/system-sleep/`. The fix for the missing hook is already merged in omarchy-pkgs (#5052), and a copy the package does not own makes that `omarchy-settings` update fail with a file conflict. The README explains how to remove such a copy.

## Added in 0.8.0

- **Last sleep:** duration of the last suspend on battery, the battery percent it used, and the drain per hour, read from the record Omarchy's sleep-stats hook writes to `/run/omarchy/last-sleep`. Like Omarchy's own panel, only suspends on battery of at least 5 minutes are shown.
- **Shallow sleep warning:** when an s2idle suspend spent less than 80% in the hardware's deep sleep (S0ix), the panel says so; the battery then drains much faster with the lid closed.

## Added in 0.7.0

- **Screen-on time** in Battery history: hours with the screen on over the last 24 hours, per hour and in total, plus the battery percent used, read from the hourly tallies Omarchy 4.6's own battery service keeps in `~/.local/state/omarchy/battery/usage.json`. Hidden on older Omarchy versions without that file.
- **Power profile follows changes at once:** the panel listens to power-profiles-daemon's change signal, so a profile switched from the keyboard, the CLI, or the plugged-in/battery switch shows immediately. The profile list is read when the panel opens and after a change, no longer every 5 seconds, which also avoids repeatedly starting `powerprofilesctl` (a Python script).
- **Bar indicator follows UPower at once:** the percentage and icon update on UPower's level and state changes instead of waiting for the 30-second poll.
- A chosen profile is highlighted immediately and reconciled if the change fails.
- The language test now drives Omarchy 4.6's file-based language selection (`OMARCHY_LANGUAGE_FILE`), as `I18n.setLanguage()` no longer exists.

## Fixed in 0.6.1

- **No false charger warnings:** a single coarse firmware energy step (10 mWh on ThinkPads) read as 1.2 W of drain over 30 seconds, so a working charger was reported as too weak while charging was paused at the limit. The warning now requires more than 1 W of loss over at least 3 minutes, or a discharging state reported by the firmware.
- The warning notification uses normal urgency, so it expires instead of staying until dismissed, and only one bar (one runs per screen) sends it, at most once per 10 minutes.

## Added in 0.6.0

- **Battery history** view (`U`): 24 hours of battery level and power use per 15 minutes with plugged-in periods highlighted, 10 days of battery energy per day, and the apps with the largest share of on-battery activity. Stored privately for 10 days with strict validation. Partial records from a shell restart are merged. Recording can be switched off and the history cleared.

## Added in 0.5.1

- **Immediate restoration on unplug:** the panel runs recovery on UPower’s unplug event, so a quick unplug and replug between timer checks still ends a temporary full charge. The 15-second timer remains the fallback.
- **From charger** and **Laptop power** rows: estimated on AC power from a laptop power model learned on battery (power versus CPU/GPU activity), measured exactly on battery. The battery part number was removed from the panel. The two telemetry columns now have four rows each.

## Added in 0.5.0

- **Using significant energy:** per-app and per-service CPU/GPU impact over the last 3 minutes, grouped by systemd unit, with battery wattage estimates above the recent idle level. Unprivileged and memory-only.
- **Charger too weak warning:** net battery power is measured from stored-energy changes when firmware reports 0 W; a plugged-in battery that is losing energy is flagged instead of shown as “Charging · 0 W”. Rate labels now say **Power use**, **Into battery**, or **Battery drain**.
- **Desktop notification** when a connected charger cannot keep up, even with the panel closed (at most once per 10 minutes).
- **Time to the charge limit** (for example, “Time to 80%”) from the measured charging rate, instead of hiding the estimate.
- Plugging in or unplugging refreshes the panel immediately through UPower events.

## Added in 0.3.0

- Compact Screen & lock settings view with a shared pair or separate battery/AC pairs, inherited defaults, presets/custom times, Apply/Cancel/Reload, Stay Awake status, and keyboard access.
- Event-driven power-source detection and activity-gated application through Omarchy's existing global idle settings. Source changes while away wait until activity resumes, preserving the stock lock deadline.
- Verified atomic configuration writes, private pre-save backups, stale-draft/concurrent-edit checks, and refusal to overwrite externally changed timeouts automatically.
- Adaptive timeout menus that open above the control when there is insufficient room below.

## Reviewed in 0.2.0

- Preserve explicit Off during removal; refuse to abandon absent batteries with pending full-charge recovery.
- Flush the recovery record before changing charging, validate saved records, and bound lock waits.
- Detect both disabled-but-limited hardware and start-threshold mismatches; show missing readings as unknown.
- Keep action errors visible, discard stale pre-action polls, disable controls when status is invalid, and report a stopped guard.
- Share button focus behavior, skip disabled keyboard actions, support keyboard battery selection, and scroll/stack constrained panels.
- Add installer failure cleanup, a local uninstall script, and production QML regression harnesses using simulated batteries.
- Full findings and verification boundaries: [REVIEW.md](REVIEW.md).

## Fixed in 0.1.2

- An active temporary session now offers **Cancel full charge** instead of repeating the start action. Mouse and keyboard use the same action; cancellation stays available after unplugging while automatic recovery is pending.
- Full-charge highlighting depends on both the temporary-session state and confirmed disabled protection.

## Fixed in 0.1.1

- The protection button is now a true On/Off toggle. Explicit Off cancels temporary recovery and is respected by the guard.
- Mouse hover no longer latches the keyboard navigation highlight, including the full-charge and power-profile buttons.
- Live checks confirmed the 100% hardware cap remains after a guard interval in Off mode, and the panel keyboard action restores the 80% cap.
- 15 backend tests and 17 presentation assertions pass, including Off across unplug/reboot and failed-toggle rollback.

## Included in 0.1.0

The default widget conflated configured presets with active charge limits. Battery Care reads `ChargeThresholdEnabled`, displays actual sysfs end thresholds separately, and uses UPower charging states rather than guessing a threshold from low charging current or a long charge-time estimate.

The replacement adds reversible charge controls, persistent temporary-session recovery, battery health and cycles, explicit power source, keyboard operation, unsupported-hardware handling, and per-battery selection.

## Before publishing

- [x] Live full-charge/unplug test on ThinkPad X1 Gen 14: cap changed to 100%, then automatically returned to 80% after unplugging (2026-09-29).
- [x] Physical reboot/login with protection enabled: timer restarted successfully and the 75–80% limits remained active (2026-09-29).
- [ ] Test reboot/login recovery during an active temporary full-charge session; the completed reboot began in protection mode.
- Test on another supported laptop and a machine without threshold support.
- Test low-resolution and vertical bar layouts; verify other Omarchy themes.
- Decide on final author identity/repository URL, then submit to the plugin directory after review.
- Review minimum supported Omarchy/UPower versions and document package installation on those versions.

## Useful next features

1. Explicit “stop managing” UI with service cleanup; Omarchy currently does not run uninstall hooks.
2. Optional full-charge completion notification.
3. Custom charge presets only through a supported, authorized backend; avoid raw root-level sysfs scripts.
4. Upstream the enabled-state indicator fix so the standard widget improves even for people who do not install Battery Care.

No performance-profile changes should silently alter charge protection. No preset should be labeled active without checking its actual enabled state. Battery diagnostics should distinguish estimates from hardware settings.
