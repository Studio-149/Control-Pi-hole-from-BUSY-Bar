# Control Pi-hole

A standalone, third-party Pi-hole v6 dashboard and blocking controller for BUSY Bar. The Bar talks directly to your Pi-hole. No Studio 149 server, account, agent or companion process is needed.

![Original front and rear launcher icons](docs/control-pi-hole-icons.png)

**Version 1.0.0. Published in the BUSY Apps Catalog on 8 December 2026.** [Official publication receipt](https://github.com/busy-app/busy-apps-catalog/pull/374#issuecomment-7518276496).

## Connect

1. Put the Bar on a network that can reach your Pi-hole. Open the **Bar’s Web UI**, select **Apps → Control Pi-hole**, and open the app’s settings. The wheel cannot enter URL or password text.
2. Enter your **Pi-hole dashboard URL**, including the scheme and any custom port or proxy prefix. For example, `https://dns.example.net/admin/` or `https://dns.example.net:9443/pi/admin/`. The app uses that origin and prefix for its API. Use a hostname or IPv4 address. URLs with a login, query, fragment, or IPv6 literal are not supported.
3. In the **Pi-hole Web UI**, use **Settings → API** to generate an application password and enter it in the Bar’s app settings. Leave it blank only if your Pi-hole already allows unauthenticated access; do not disable its authentication for this app. The input is marked sensitive for UI masking. Masking does not establish encrypted storage or remove the need to protect access to the Bar’s Web UI and HTTP API.
4. Save and launch **Control Pi-hole**. It reads status and statistics automatically without changing blocking. If you’re on Setup, press **Start/Pause** or the wheel to retry; a successful connection opens the dashboard. From the dashboard, use **Refresh status** in the wheel menu after editing settings.
5. Prefer a trusted HTTPS certificate and the exact HTTPS URL. The app does not follow redirects, bypass certificate checks, or downgrade HTTPS. For an HTTP-only Pi-hole on a **trusted LAN**, explicitly enable **Allow plaintext HTTP**. HTTP exposes the password and session to observers on the network. Never publish your Pi-hole admin interface on the Internet just to use this app. See [HTTPS setup and self-signed certificates](docs/HTTPS.md).

## Use it

- **Turn the wheel** within the action menu or duration picker. The overview stays on the four useful stats. The app does not fetch or display client names, domain rankings, or query history.
- **Press Start/Pause** when blocking is on to open **Pause Duration**. Turn to choose a preset (30 seconds, 2, 5 or 15 minutes), a custom duration (1–1,440 minutes), or **Until resumed**. Press the wheel once to review and again to confirm. When blocking is off, **Start/Pause → press the wheel** reviews and confirms enabling it. Pressing the wheel from the dashboard opens all actions. Back cancels without sending a change. Start/Pause in the custom picker enables 15-minute detents for four seconds; otherwise each detent is one minute.
- Pi-hole performs the pause, not the Bar. A timed pause expires even if the Bar is off. DNS stays running. An indefinite pause has no automatic restart. To change the duration of a pause already in progress, resume blocking first; the app never silently restarts another timer.
- The overview shows the same four stats on both displays: total queries, blocked queries, blocked percentage and domains on lists. The front abbreviates numbers to fit. The front keeps all four tiles visible when blocking is off. A soft green outline means blocking is active, a solid dim red outline means blocking is off until enabled, and a timed pause drains the red outline clockwise from top center. For an existing timer, the outline is relative to the time remaining when the app first sees it. The rear shows the explicit blocking status and countdown. While open, blocking status refreshes about every **6 seconds** (about **2.5 seconds** during the last 15 seconds of a timed pause). Stats refresh about every **30 seconds**; slow or failed requests can extend that interval. If a stats refresh fails or the numbers are too old, the front says **STATS STALE** instead of showing old numbers. The frame can still show current blocking status. The rear dims the last known numbers and shows their age. If blocking status itself is unavailable, the front says **OFFLINE** instead. The app re-reads confirmed state after a change and checks for external changes while open. A lost write acknowledgement is reconciled, not automatically retried. No background monitoring while the app is closed.

Settings stay on your Bar. Pi-hole statistics and hostnames are read in memory, not shipped to Studio 149. Synthetic data is used for testing and gallery captures.

## Develop and verify

Node 24. Use `npm ci`, then `npm run typecheck && npm test && npm run build`. The app archive is `dist/dev.studio149.piholecontrol.tgz`.

See the [app brief](docs/APP-BRIEF.md), [native screenshots](docs/SCREENSHOTS.md), [verification notes](docs/VALIDATION.md), and [Pi-hole API authentication](https://docs.pi-hole.net/api/auth/). This app is not affiliated with Pi-hole or BUSY. [MIT License](LICENSE) · [Bundled notices](src/THIRD_PARTY_NOTICES.txt).
