# Control Pi-hole privacy and network use

Control Pi-hole runs on your BUSY Bar. There is no Studio 149 account, relay, analytics, or telemetry. The app talks to the single Pi-hole v6 URL you configure. It reads aggregate query statistics and blocking state, and sends a blocking change only after confirmation. It does not retrieve individual query histories, domain rankings, or client names.

The address, optional application password and HTTP opt-in are Bar app settings. The app marks the password as sensitive for UI masking. This is not a claim that the firmware encrypts it at rest. Protect access to the Bar and its Web UI. The app keeps the Pi-hole session token and fetched statistics in memory while it runs, and attempts to end the session on exit. Pi-hole can expire a session if the Bar disconnects.

Use HTTPS with a certificate trusted by the Bar. The app does not follow redirects or downgrade to HTTP. Explicitly enabling HTTP sends credentials and API data unencrypted on that connection; use it only on a trusted local network. Do not expose your Pi-hole admin interface publicly just to use the app.

All Catalog screenshots use synthetic data.
