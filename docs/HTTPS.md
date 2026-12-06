# HTTPS setup and evidence

Use Pi-hole v6's final HTTPS dashboard address, for example `https://dns.example.net/pihole/admin/`. The Bar must be able to resolve and reach that hostname from its own network. The server must present a complete certificate chain trusted by the Bar's firmware, with a certificate whose name matches the hostname you enter. Do not copy a URL with an embedded password, a query, or a redirect. The app preserves a supported port or proxy prefix and connects directly to the configured Pi-hole; no companion, relay, or external test service is needed to use it.

1. In the Bar's Web UI, open **Apps → Control Pi-hole**, enter the final address and a dedicated Pi-hole v6 app password, and leave **Allow plaintext HTTP** off.
2. On the Bar, press **Start** to reload settings and test without changing blocking. A successful setup shows status and available aggregate statistics. **OFFLINE** can mean that the name is not reachable, the connection failed, or the certificate was not trusted. Check the hostname, chain, expiry, and network first. **NOT PI-HOLE** points to the API route, reverse-proxy prefix, or an unwanted redirect. **AUTH FAILED** means the server challenged authentication and the app could not authenticate.
3. Do not disable certificate checks or copy a private CA certificate into the app. If you deliberately must use HTTP on a trusted local network, set an explicit `http://` address and opt in separately; the credential and session can travel without encryption. There is no automatic downgrade from HTTPS.

## Verification scope

A repeatable check runs the installed app in the official emulator with firmware **1.5.1**, API **27.16.0**. It uses a fresh emulator data directory and permits only two ephemeral local ports: a reference HTTP 404 fixture and a self-signed HTTPS fixture. The app also makes a credential-free GET to the public `example.com` reserved example domain to exercise a trusted TLS connection. No account data, logs from a real Pi-hole, or live blocking controls are used.

| Path | Observed result | Does not establish |
| --- | --- | --- |
| Explicit local HTTP with opt-in, reference fixture | One unauthenticated GET to the synthetic proxy path received 404 and showed **NOT PI-HOLE**. | HTTPS trust or security. |
| Publicly trusted HTTPS, stock JS runtime in official emulator | The exact app showed the same **NOT PI-HOLE** screen after the credential-free request, not the offline screen. | Pi-hole authentication or dashboard data over trusted HTTPS. |
| Disposable local self-signed HTTPS, same runtime | Emulator logged TLS failure and the fixture observed a failed handshake and no HTTP request, login or downgrade. | Physical Bar rejection of the same certificate. |
| Physical BUSY Bar, separate Pi-hole FTL 6.9 fixture | Official firmware 1.5.1 negotiated TLS 1.3, handled the authentication challenge, signed in with a dedicated application password, and loaded blocking status and aggregate metrics. Both displays rendered the dashboard. | Does not qualify the existing household Pi-hole's self-signed HTTPS endpoint. |

The emulator runs the stock JS runtime but uses host Node/OpenSSL to implement network TLS with the firmware root bundle. The physical Bar uses mbedTLS. TLS protocol negotiation, certificate-chain building, routing, and device DNS can differ; a successful browser, host curl, or emulator call is not a physical-Bar pass. See the [official emulator networking implementation](https://github.com/busy-app/busybar-emulator/blob/dc97750700d5a8921d7b34a598b786bbd9381139/packages/server/http-client.mjs) and [Pi-hole authentication docs](https://docs.pi-hole.net/api/auth/).

The physical test used the 1.0.0 app binary with only its temporary app ID and display name changed, leaving the owner's installed copy and settings untouched. A temporary LAN-only TLS listener presented a trusted certificate and forwarded only authenticated reads and session requests to a disposable Pi-hole. The test recorded a 401 challenge, then 200 responses for authentication, blocking status, and summary; it sent no blocking write. The temporary app, test container, DNS records, and local certificate materials were removed and the certificate revoked.

To rerun the emulator check from the repository root with Node 24, OpenSSL, and the official emulator checkout:

```sh
npm run build
BUSY_EMULATOR_DIR=/path/to/busybar-emulator node test/https-native.mjs
```

Set `PIHOLE_ARCHIVE` to test an existing, exact release archive rather than the default build. Override `PIHOLE_FIXTURE_HOST` only with a non-loopback IPv4 address assigned to the test computer. The test removes its keys, listeners and emulator state. It saves the archive checksum, results, and screen captures under `.busy-test/https/` by default.
