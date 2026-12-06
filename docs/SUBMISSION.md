# Control Pi-hole catalog candidate

**Prepared, not submitted.** The 1.0.0 [draft manifest](catalog/manifest.yml) pins `2f3da6b657f1cfceccff64619c3c6b95625c1329`. The [draft PR text](catalog/PR-DRAFT.md) includes the release summary, AI disclosure and unchecked author declarations.

## Category: Dev & Monitoring

Control Pi-hole is a network service dashboard with controls: DNS query counts, block rate, and the health and state of an active filter. [Dev & Monitoring](https://apps.busy.app/categories/dev-monitoring) already includes Net Traffic and operational tools that also take actions. [Smart Home](https://apps.busy.app/categories/smart-home) fits household device controls such as Home Assistant lights, not a DNS service. [Utilities](https://apps.busy.app/categories/utilities) is the fallback when no more specific category fits.

**Store card:** Watch Pi-hole v6 DNS stats and pause or resume blocking from your BUSY Bar.

**Gallery order:** Live four-stat dashboard, pause-duration picker, red frame mid-countdown, indefinite pause, and setup. Rear captures add exact blocking status and the enable review. All images are native-size stock-emulator captures with synthetic data.

## Ready-to-file packet

- [Pinned manifest](catalog/manifest.yml) · [Draft PR](catalog/PR-DRAFT.md) · [Validation](VALIDATION.md) · [Native gallery](SCREENSHOTS.md) · [Privacy](PRIVACY.md)
- The patch fixes explicit Setup recovery and stale statistics on the front, and includes both bundled MIT notices. The pinned app is verified in the official emulator and was installed and checked read-only on a physical Bar over trusted-LAN HTTP. Authenticated trusted HTTPS also passed on physical hardware against a separate disposable Pi-hole. See [HTTPS test scope](HTTPS.md). Public source repository and write access were verified. The exact app ID is not in the live Catalog and no matching Catalog PR was found at preparation.
- Once the owner authorizes filing, copy **only** the manifest to `applications/dev.studio149.piholecontrol/manifest.yml` in the BUSY Apps Catalog repository. Review current [Terms for Authors](https://github.com/busy-app/busy-apps-catalog/blob/main/TERMS.md) and complete author declarations before opening the PR.
- Contest participation is optional and requires accepting the [contest rules](https://busy.app/pages/terms-of-js-apps-contest) separately. Contest entry deadline: Dec 7, 2026 at 23:59 UTC (Dec 8 at 00:59 Munich). BUSY must publish an approved entry by Dec 10 for eligibility. Social media drafts are separate; nothing has been posted. No catalog or contest declaration was made.
