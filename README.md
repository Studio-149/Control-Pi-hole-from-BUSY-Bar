# Control Pi-hole

A standalone, third-party Pi-hole v6 dashboard and blocking controller for BUSY Bar. The Bar talks directly to your Pi-hole. No Studio 149 server, account, agent or companion process is needed.

![Original front and rear launcher icons](docs/control-pi-hole-icons.png)

**Status:** 0.2.0 development preview. Not yet in the BUSY Catalog.

## Connect

1. Put the Bar on a network that can reach your Pi-hole. Open the **Bar’s Web UI**, select **Apps → Control Pi-hole**, and open the app’s settings. The wheel cannot enter URL or password text.
2. Enter your **Pi-hole dashboard URL**, including the scheme and any custom port or proxy prefix. For example, `https://dns.example.net/admin/` or `https://dns.example.net:9443/pi/admin/`. The app uses that origin and prefix for its API. Use a hostname or IPv4 address. URLs with a login, query, fragment, or IPv6 literal are not supported.
3. In the **Pi-hole Web UI**, use **Settings → API** to generate an application password and enter it in the Bar’s app settings. Leave it blank only if your Pi-hole already allows unauthenticated access; do not disable its authentication for this app. The input is marked sensitive for UI masking. Masking does not establish encrypted storage or remove the need to protect access to the Bar’s Web UI and HTTP API.
4. Save, launch **Control Pi-hole**, and press **Start/Pause** to reload and test. The test only reads status and statistics; it does not change blocking. If needed, edit settings in the Web UI and test again without reinstalling.
5. Prefer a trusted HTTPS certificate and the exact HTTPS URL. The app does not follow redirects, bypass certificate checks, or downgrade HTTPS. For an HTTP-only Pi-hole on a **trusted LAN**, explicitly enable **Allow plaintext HTTP**. HTTP exposes the password and session to observers on the network. Never publish your Pi-hole admin interface on the Internet just to use this app.

## Use it

- **Turn the wheel** to browse the overview, cached/forwarded queries, and 24-hour chart. Client and blocked-domain rankings are off by default; enable them in settings if you want those names visible on your desk. Pi-hole privacy restrictions still apply.
- **Press the wheel** for actions. Review, then confirm **Resume**, a **30-second, 2-, 5-, or 15-minute pause**, a **custom pause** (1–1,440 minutes), or **Pause until resumed**. Back cancels without sending a change. Start/Pause in the custom picker enables 15-minute detents for four seconds; otherwise each detent is one minute.
- Pi-hole performs the pause, not the Bar. A timed pause expires even if the Bar is off. DNS stays running. An indefinite pause has no automatic restart. To change the duration of a pause already in progress, resume blocking first; the app never silently restarts another timer.
- The overview shows the same four stats on both displays: total queries, blocked queries, blocked percentage and domains on lists. The front abbreviates numbers to fit and shows a compact version of the 24-hour chart. The green edge means blocking is active. The front prioritizes **PAUSED** with countdown, **OFF MANUAL**, and **OFFLINE**. The app re-reads confirmed state after a change and checks for external changes while open. A lost write acknowledgement is reconciled, not automatically retried. No background monitoring while the app is closed.

Settings stay on your Bar. Pi-hole statistics and hostnames are read in memory, not shipped to Studio 149. Synthetic data is used for testing and gallery captures.

## Develop and verify

Node 24. Use `npm ci`, then `npm run typecheck && npm test && npm run build`. The app archive is `dist/dev.studio149.piholecontrol.tgz`.

See the [app brief](docs/APP-BRIEF.md), [native screenshots](docs/SCREENSHOTS.md), [verification notes](docs/VALIDATION.md), and [Pi-hole API authentication](https://docs.pi-hole.net/api/auth/). This app is not affiliated with Pi-hole or BUSY. [MIT License](LICENSE).
