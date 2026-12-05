# Verification

- Native app ID: `dev.studio149.piholecontrol`. Current candidate 0.4.0.
- Build from locked dependencies on Node 24, including typecheck and focused tests.
- Stock BUSY emulator firmware 1.5.1 / API 27.16.0. Run `BUSY_EMULATOR_DIR=/path/to/busybar-emulator node test/native.mjs` after building. The smoke starts an isolated emulator, explicitly allows only the ephemeral port of its synthetic service, drives real wheel/button input, and writes screenshot evidence under `.busy-test/`. It never uses a live Pi-hole.
- Disposable Pi-hole FTL interoperability: `bash test/real-ftl.sh` on an isolated ARM64 test computer with Docker and Node 24. That script creates an ephemeral container and fixture credential, binds Web API access to host loopback only, publishes no DNS port, and removes the container on exit. Never substitute your production Pi-hole for this test.
- Pauses POST only to `/api/dns/blocking` with an explicit boolean and seconds or null. No service stop, network scan, or production topology change. No automatic replay after a lost response. Status is re-read and missing statistics display as unknown.
- Firmware's stock request path is used for TLS and takes no trust override. The native smoke uses a synthetic HTTP endpoint with explicit opt-in; trusted HTTPS and device settings presentation still need physical Bar qualification. The authentication fixture is not evidence that every external proxy and app-password configuration is compatible.
- Remaining release gates: trusted HTTPS on stock hardware and final physical acceptance. No upstream submission authorized.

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
