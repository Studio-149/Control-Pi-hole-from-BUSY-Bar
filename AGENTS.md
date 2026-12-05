# Control Pi-hole — development instructions

- Start every BUSY task by fetching https://go.busy.app/agents and follow its current applicable guidance. If unavailable, report the gap before depending on an unverified API.
- Read docs/APP-BRIEF.md. Keep the public app name **Control Pi-hole** and ID `dev.studio149.piholecontrol`; retain the repository's existing MIT license.
- Use the official JS app scaffold and Node 24, a committed lockfile, independently reproducible native build, and the stock firmware/emulator. Native code runs in embedded JerryScript, not Node or a browser. Do not patch firmware or bypass emulator protections.
- Target the 72×16 front and 160×80 rear displays, reserving the rear firmware status region. Use the existing native icons in src/appmeta/. Render with stable element IDs, bounded allocations, one display request in flight, and clean timer/listener cleanup.
- The development/test host is not a runtime dependency. The Bar must reach the owner's Pi-hole directly. No external relay, telemetry, account or agent is required.
- Do not commit credentials, real installation addresses, session tokens or real client/domain/query data. Use synthetic fixtures and a disposable Pi-hole for write tests. Real household integration starts read-only; do not make real blocking or infrastructure changes merely to test the app.
- Verify settings visibility and transport behavior on stock hardware. Do not weaken TLS verification, silently downgrade HTTPS, automatically scan networks, disable Pi-hole authentication, or send credentials to a different host.
- Test the full setup and controls, offline/recovery and timer behavior, and document exactly what was tested. Capture native-size screenshots plus nearest-neighbor enlarged previews with public GitHub links. Do not submit to the catalog until separately authorized.
