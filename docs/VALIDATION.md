# Verification

- Native app ID: `dev.studio149.piholecontrol`. Current candidate 1.0.0.
- Build from locked dependencies on Node 24, including typecheck and focused tests.
- Stock BUSY emulator firmware 1.5.1 / API 27.16.0. Run `BUSY_EMULATOR_DIR=/path/to/busybar-emulator node test/native.mjs` after building. The smoke starts an isolated emulator, explicitly allows only the ephemeral port of its synthetic service, drives real wheel/button input, and writes screenshot evidence under `.busy-test/`. It never uses a live Pi-hole.
- Disposable Pi-hole FTL interoperability: `bash test/real-ftl.sh` on an isolated ARM64 test computer with Docker and Node 24. That script creates an ephemeral container and fixture credential, binds Web API access to host loopback only, publishes no DNS port, and removes the container on exit. Never substitute your production Pi-hole for this test.
- Pauses POST only to `/api/dns/blocking` with an explicit boolean and seconds or null. No service stop, network scan, or production topology change. No automatic replay after a lost response. Status is re-read and missing statistics display as unknown.
- Firmware's stock request path is used for TLS and takes no trust override. The core native smoke uses a synthetic HTTP endpoint with explicit opt-in; see [HTTPS](HTTPS.md) for separate test coverage and the physical TLS limitation. The authentication fixture is not evidence that every external proxy and app-password configuration is compatible.
- Physical integration was verified using trusted-LAN HTTP on 0.9.0. The physical trusted HTTPS test used a separate Pi-hole fixture, described below. No upstream submission authorized.

## 0.1.0 results

- Locked build, TypeScript and 11 focused tests passed on Mac and PiCodex (Linux ARM64).
- Stock firmware smoke: 20 checks passed, including bad credentials and recovery, bounded stats, confirmation/cancel, timed and custom pause, app restart during pause, external state changes, and indefinite pause with a lost write acknowledgement. See the [native report](native-validation.json) and [screens](SCREENSHOTS.md).
- PiCodex disposable Pi-hole 2026.11.0 / FTL 6.9: authenticated summary/history/top-list reads, timed pause and expiry, no timer reset, indefinite pause and manual resume. DNS responded inside the fixture during both pause types. The test used the container's temporary admin password to validate the wire protocol. No production Pi-hole, DNS settings or physical Bar were changed.

## 0.2.0 results

- Typecheck, 11 focused tests and all 20 stock firmware smoke checks passed on the updated dashboard. Both displays were captured through the native firmware and checked visually. The transport source is unchanged from the 0.1.0 isolated FTL 6.9 test.

## 0.3.0 results

- 11 focused tests and 23 stock firmware smoke checks passed. The smoke asserts that only the front status edge changes when blocking is paused, that the Enable shortcut requires confirmation, and that recovery and expiry remain read-only.
- PiCodex isolated FTL 6.9 test generated an actual application password via the fixture API, checked that configuration administration remained off, and then used that password for stats, timed and indefinite pauses, and confirmed manual enable. The fixture DNS resolver stayed online throughout. The test did not use household settings or credentials.

## 0.4.0 render path

- On the stock physical Bar, 0.3.0 took a median 2,048 ms from a wheel input request to observed rear page change over six Overview/Traffic transitions. The screen readback alone took a median 283 ms. Over the same LAN, five authenticated Pi-hole reads each took a median 1.3 ms for status and 1.5 ms for summary. No household blocking changes were made to profile it.
- Replaced dozens of retained rectangle elements with two compact bitmap layers, and stopped generating unchanged scenes on every timer tick. Typecheck, 11 focused tests and all 23 stock emulator smoke checks passed on 0.4.0. The backend transport and write confirmation contract did not change.
- Physical follow-up: 0.4.0 installed without changing its settings or other apps. The same six Overview/Traffic transitions measured 1,530, 829, 608, 715, 2,460, and 561 ms (median 772 ms). Launch request to first observed live dashboard was 9.63 s. This is a material improvement, not elimination of stalls. Timings include network input and rear screen readback; test did not send any blocking command.

## 0.5.0: lean dashboard

- Removed the 24-hour chart, top-domain rankings, client names, and all related API calls and settings. The dashboard and aggregate DNS traffic use the same summary response. Blocking controls and session behavior are unchanged.
- Typecheck, 10 focused tests, and 23 stock emulator checks passed. The emulator checked the two-page wheel loop and enforced the endpoint allowlist throughout setup, navigation, pause, resume, and recovery. The disposable FTL 6.9 test verified application-password reads, pause, expiry, manual resume, and DNS answers during pauses.
- Installed on the same physical Bar; connection settings and other apps verified unchanged. Six Overview/Traffic transitions measured 505, 519, 500, 478, 481, and 495 ms (median 497.5 ms), including the screen readback. One launch took 4.10 seconds to the observed live dashboard. These short runs do not establish which individual change caused the difference. No household blocking command was sent.

## 0.6.0: blocking indicator and countdown

- The retained one-pixel-high strip is separate from the metric tiles. Green means on, red means paused indefinitely, and amber segments drain as a timed pause counts down. Unknown or stale state uses neutral gray. The meter uses existing status reads and does not change polling or issue writes.
- Typecheck, 12 focused checks and 28 stock emulator checks passed. The emulator verified the green and red edges, decreasing timed-pause segments, retained metrics, and no countdown writes. A disposable FTL 6.9 test fed real application-password timer replies into the meter, verified it drained without resetting, and checked DNS during pauses.
- Installed on the same physical Bar with connection settings and other apps unchanged. Observed the solid red edge with blocking already off. Six Overview/Traffic transitions measured 504, 521, 498, 454, 439 and 435 ms (median 476 ms; 0.5.0 baseline 497.5 ms). One launch took 4.36 s. No home blocking command or live timed pause was tested; the short comparison does not establish a performance improvement.

## 0.7.0: one-screen release candidate

- Home shows four aggregate metrics and the blocking strip, with the wheel reserved for Actions and Custom Pause. The startup cue sends only the visible elements. No network calls, retry rules or blocking controls were added.
- An independent clean install on pinned Node v24.16.0 passed typecheck, 12 focused checks and package build. All seven installable files matched the physical test package byte for byte; the archive envelope is not bit-reproducible across builds. The stock emulator passed 28 interactive checks. Local Catalog preflight passed all 54 applicable offline checks with no warnings; submission-only/online checks remain for BUSY.
- Four stock emulator launches per variant: a minimal one-draw probe showed its first cue at median 297 ms. 0.6.0 showed a cue at 511 ms and live stats at 709 ms; 0.7.0 at 514 ms and 653 ms. This comparison does not locate the physical Bar's firmware time. Use `BUSY_EMULATOR_DIR=... PIHOLE_BASELINE_ARCHIVE=... node test/startup.mjs` after building to reproduce it with synthetic data; omitting the baseline runs only the probe and current build.
- Physical 0.7.0 live dashboard observed in 4.10–4.18 s across four app launches (0.6.0: 4.33–4.50 s across four). Three matched first-cue observations on 0.7.0: 2.85–2.91 s (0.6.0: 3.19–3.21 s). OK opened Actions in about 0.39 s on the physical Bar; the wheel no longer changes pages at home, it selects within Actions, and Back returns to Overview. No home blocking settings or app connection settings changed. The physical integration remains the explicitly opted-in trusted-LAN HTTP setup, not a physical HTTPS test.

## 0.8.0: pause picker on both screens

- Softer green wraps all four front edges when blocking is active. The numbers remain clear inside it; red and amber keep their previous meaning. Frame pixels are in a precomputed retained image and add no polling.
- Start/Pause opens the duration picker while blocking is active. Front and rear update with the wheel; pressing OK reviews before a second press confirms. Back returns to the preceding screen. Custom duration is visible without scrolling through all presets.
- Typecheck, 12 focused checks, 32 native emulator checks and 54 local Catalog preflight checks passed. On the physical Bar, all four edges matched the new green, Start opened duration selection in 388 ms, and the wheel updated both screens. Action menu entry and Back were verified on hardware; no household blocking change was sent.

## 0.8.1: dimmer status edge

- Reduced just the green and red status pixels; tile text, menu labels, amber countdown, and device-wide brightness are unchanged. Typecheck, 12 focused checks, 32 native emulator checks (including exact status colors), and 54 local Catalog checks passed.

## 0.9.0: clockwise status frame

- Active is dim green all around. Indefinite pause is a full dim red frame. A timed pause begins with a notch at top center and clears clockwise in 32 steps, leaving one continuous red arc. The rear still displays time left. Each side is retained separately, so only changed sides are sent. The existing read cadence and write confirmation are unchanged.
- Typecheck, 13 focused and 32 stock emulator checks passed. The emulator verified the full green and red frames, ordered clockwise clearing, no extra blocking write, and automatic recovery to green. The real disposable FTL 6.9 test verified countdown against authenticated timer replies, expiry, manual resume and DNS responses. All 54 local Catalog preflight checks passed.

## 0.9.0 Catalog preparation and packaged notices

- Rebuilt from a clean locked dependency install on Node 24.16.0. All seven files already tested and installed on the Bar were byte-identical; the only additional archive file is the distribution notice for the bundled MIT-licensed BUSY runtime library. No restart or new install was needed on the Bar.
- Re-ran 13 focused tests, 33 interactive stock-emulator checks, and 54 local Catalog checks without warnings. The native run verifies the countdown progresses past the top-right corner and captures the mid-countdown listing image with synthetic data. BUSY's latest release at preparation was firmware 1.5.1. Remote Catalog review and publication have not taken place.

## 0.9.1: final review fixes

- A successful read-only retry from the explicit Setup screen now opens Overview. A failed statistics refresh suppresses cached numbers on the front and marks them **STATS STALE** separately from the blocking outline. The rear keeps dimmed last-known numbers and their age. A successful refresh restores the tiles. Full disconnect shows **OFFLINE** instead.
- Node 24.16.0 clean locked build, typecheck, 13 focused tests, 40 [stock emulator checks](native-validation.json), and all 54 applicable local Catalog preflight checks passed. The emulator verified actual launcher exit after a short Back press, with no blocking write. The Catalog's hosted checks and author attestations are separate.
- On PiCodex, an isolated ARM64 Pi-hole FTL 6.9 with a generated application password passed stats, timed and indefinite pauses, expiry, manual resume and live DNS inside the fixture. The install archive was checked for the exact MIT texts of both bundled dependencies, BUSY TypeScript library and openapi-fetch.
- The [separate HTTPS run](https-validation.json) on the same tested archive reached a public trusted TLS origin without credentials and rejected a self-signed local endpoint before application data, without downgrade. This qualifies the [emulator transport](HTTPS.md), not authenticated Pi-hole HTTPS on a physical Bar. No release patch was installed on the home Bar and no household settings changed.

## 1.0.0: initial public candidate

- Carries forward the reviewed 0.9.1 fixes. Clean build on Node 24.16.0, typecheck, 13 focused tests, [40 native emulator checks](native-validation.json), and 54 applicable local Catalog preflight checks passed. The [separate HTTPS results](https-validation.json) record the exact tested 1.0.0 archive.
- Installed that 1.0.0 archive on a physical BUSY Bar running 1.5.1. The existing trusted-LAN HTTP settings and other installed apps were retained. Confirmed the live four-tile front and rear overview with no blocking write; launch to observed live dashboard was 4.57 seconds in this single smoke run.
- Trusted HTTPS and self-signed rejection were verified in the official emulator. The physical Bar also authenticated successfully to a separate disposable Pi-hole FTL 6.9 over trusted TLS 1.3, then displayed its blocking state and aggregate metrics. The diagnostic build differed from 1.0.0 only in app ID and name to preserve installed settings. See [HTTPS test scope](HTTPS.md). The household instance's HTTPS presents a self-signed chain and was not switched. No verification bypass or household DNS change was made.
