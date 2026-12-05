# App brief: Control Pi-hole

## Product boundary

Standalone native BUSY Bar app for an owner's existing Pi-hole v6. The longer repository name describes the platform; the app manifest and catalog use Control Pi-hole. Initial support is one configured Pi-hole instance. Multiple instances are a possible follow-up, not a prerequisite. This brief records the product goal and release gates. See the README for the implemented preview.

## Interaction

- Front: prominent ACTIVE, OFF with countdown, OFF MANUAL, and OFFLINE/UNKNOWN states. Keep the state recognizable without color alone.
- Wheel: browse statistics or select a duration/menu action; OK opens/accepts actions; Back cancels or exits. Test the Start/Pause shortcut before finalizing its mapping. No accidental toggle when browsing. Confirm indefinite pauses explicitly.
- Offer timed presets and a custom duration, indefinite pause and immediate resume. A server-owned timer must expire independently of the Bar; never stop the DNS service itself.
- Rear: summary (total/blocked queries, percentage blocked, active clients, blocklist domains), 24-hour activity, cached/forwarded counts and bounded top-domain/client lists. Honor the server's privacy settings; don't treat missing values as zero. Label time windows.
- Announce confirmed changes once while the app runs. Optional sound is a follow-up; never claim background monitoring while the native app is closed. Refresh on launch. Show stale timestamps and distinguish pending/unknown operations from success. After an ambiguous write response, read the current state before retrying.

## Setup and connection

Use native app settings for a user-entered address and application credential, with a guided first-run screen and a read-only test. Accept dashboard URLs as well as base URLs, preserving supported custom ports and reverse-proxy prefixes. Normalize trailing /admin/ or /api paths without guessing a different host. Support the documented authentication flow and expiry/renewal behavior. Verify app-password permissions against real v6 and disclose any limitations. Prefer trusted HTTPS; if HTTP is offered, explicitly disclose plaintext transport and restrict usage guidance to trusted networks. Never automatically downgrade or bypass certificate checks. Keep secrets out of logs, fixtures and screenshots. Verify actual device settings security before promising masking or encryption.

A setup test must not change blocking. Make errors actionable: invalid address, authentication failure, unsupported server/version, offline, timeout, malformed payload or TLS error. Retry without reinstalling. Ship blank connection defaults.

## API and implementation references

- [Pi-hole API](https://docs.pi-hole.net/api/) and [authentication](https://docs.pi-hole.net/api/auth/)
- [Blocking contract](https://github.com/pi-hole/FTL/blob/master/src/api/docs/content/specs/dns.yaml): GET /api/dns/blocking; POST with explicit blocking boolean and timer in seconds or null. Read after write.
- [Statistics contract](https://github.com/pi-hole/FTL/blob/master/src/api/docs/content/specs/stats.yaml): summary, bounded top lists; verify /api/history against the installed version.
- [BUSY agent guidance](https://go.busy.app/agents).

Serialize remote calls; poll blocking state on a useful human timescale and fetch larger statistics less often/on demand. Bound response sizes and memory, handle auth failures with backoff, and keep input responsive. Confirm direct native networking early on the actual device.

## Release gate

- [ ] Independent locked build, typecheck and tests.
- [ ] Fixture and isolated Pi-hole tests: timed/custom and indefinite pauses, manual resume, expiry, external changes, failure and lost acknowledgement, restart during pause, auth expiry, offline recovery.
- [ ] Clean installation with public setup guide; correct bad address/credential and reconnect.
- [ ] Direct physical Bar connection with development services stopped; verify read-only live status and stats first.
- [ ] Check DNS continues to answer in isolated pause tests.
- [ ] Verify native art and controls on both displays; capture synthetic data for catalog media.
- [ ] Document supported versions, actual setup, credential handling, privacy and limitations; no submission without authorization.
