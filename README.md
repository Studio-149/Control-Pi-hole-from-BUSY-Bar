# Control Pi-hole

A standalone, third-party Pi-hole dashboard and blocking controller for BUSY Bar, developed by Studio 149.

![Control Pi-hole launcher art — enlarged front and rear native icons](docs/control-pi-hole-icons.png)

**Project status:** development preparation; the native app is not yet implemented or released.

## Planned features

- Glanceable blocking state, remaining pause time and offline/stale status.
- Resume blocking, pause for a preset or custom duration, or pause until manually resumed.
- Dashboard totals, blocked percentage, clients, blocklist size, a 24-hour chart, and bounded top-domain/client views.
- In-app notices for confirmed blocking changes, including changes made from the Pi-hole web interface.

The application targets Pi-hole v6 initially. It will connect directly to a user-configured Pi-hole. No Studio 149 server, account, agent or companion process is required for normal operation.

## Planned setup

1. Install and launch the app. Follow the on-device guidance to its BUSY Bar settings.
2. Enter the address used to open your Pi-hole dashboard (including a custom port or proxy prefix, if applicable).
3. Enter the Pi-hole application password if authentication is enabled. See [Pi-hole authentication documentation](https://docs.pi-hole.net/api/auth/).
4. Save, then test the connection. The test only reads the blocking state and statistics.

The actual setup screens, exact settings navigation, supported firmware and credential handling will be documented after testing. Prefer HTTPS with a trusted certificate. Never expose the Pi-hole administration interface to the public Internet solely for this app.

## Development

See [AGENTS.md](AGENTS.md) and [the implementation brief](docs/APP-BRIEF.md). Start with [BUSY's current agent guidance](https://go.busy.app/agents). The native package must build independently of private development tools.

Control Pi-hole is a third-party application, not an official Pi-hole or BUSY product. The launcher artwork is an original Studio 149 raspberry-and-switch design. See [Pi-hole's third-party app guidance](https://pi-hole.net/developing-apps-for-pi-hole/).

[MIT License](LICENSE)
