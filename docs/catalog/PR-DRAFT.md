# Draft Catalog PR (not filed)

**Title:** Add Control Pi-hole (dev.studio149.piholecontrol) 1.0.0

## Description

Control Pi-hole is a one-screen DNS dashboard and blocking control for an existing Pi-hole v6. Four aggregate metrics stay visible while current; the frame independently shows whether blocking is active, paused indefinitely, or counting down to automatic resume. Press Start/Pause to choose a duration, turn the wheel to select, and review before confirming. Settings live on the Bar; it talks directly to Pi-hole without a relay or telemetry.

- Category: **Dev & Monitoring**
- [Exact source and listing manifest](manifest.yml)
- [Setup and controls](../../README.md) · [Native screenshots](../SCREENSHOTS.md) · [Verification](../VALIDATION.md) · [Privacy and network use](../PRIVACY.md)

## Author checklist

Unchecked until the author confirms these declarations.

- [ ] I've read the [terms for authors](https://github.com/busy-app/busy-apps-catalog/blob/main/TERMS.md) and my app follows them
- [ ] I'm the author of the app or have write access to its repository
- [ ] The app builds with `busy-cli build`, and its lock file is committed
- [ ] The manifest follows the Catalog manifest format
- [ ] I've described the buttons in `controls`, or my app does not use them
- [ ] I've tested the app on a BUSY Bar running the latest release firmware or using the official [BUSY Bar Emulator](https://github.com/busy-app/busybar-emulator)
- [ ] All screenshots were captured from a BUSY Bar or the official [BUSY Bar Emulator](https://github.com/busy-app/busybar-emulator)
- [ ] (optional) My app takes part in the BUSY JS Apps Contest, and I accept the [contest rules](https://go.busy.app/terms-of-js-apps-contest)

## AI usage

Fully AI-generated under Studio 149's product direction. AI generated the app implementation, original pixel icons, tests, and draft listing. Native screenshots are real captures from the official emulator connected to a synthetic Pi-hole fixture. The bundled BUSY TypeScript library and openapi-fetch are credited in the distribution notice.
