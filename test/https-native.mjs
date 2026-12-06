import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttp } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const exec = promisify(execFile);
const emu = process.env.BUSY_EMULATOR_DIR;
assert.ok(emu, 'Set BUSY_EMULATOR_DIR to an official emulator checkout');
const host = process.env.PIHOLE_FIXTURE_HOST ??
  Object.values(networkInterfaces()).flat().find(x => x.family === 'IPv4' && !x.internal)?.address;
assert.ok(host && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) && !host.startsWith('127.'), 'Set PIHOLE_FIXTURE_HOST to this host’s test IPv4 address');
assert.ok(Object.values(networkInterfaces()).flat().some(x => x.address === host && !x.internal), 'Test IPv4 must belong to this computer');
const at = name => pathToFileURL(join(emu, 'packages/server', name));
const { startServer } = await import(at('server.mjs'));
const { encodeScreenPng } = await import(at('capture/png.mjs'));
const { barLog } = await import(at('cli/system.mjs'));
const root = await mkdtemp(join(tmpdir(), 'busy-pihole-tls-'));
const out = resolve(process.env.BUSY_TEST_OUT ?? '.busy-test/https');
const id = 'dev.studio149.piholecontrol';
const archive = join(root, 'candidate.tgz');
const httpRequests = [], tlsRequests = [], tlsErrors = [];
let plain, untrusted, bar;

function listen(server) {
  return new Promise((ok, no) => {
    server.once('error', no);
    server.listen(0, host, () => { server.off('error', no); ok(server.address().port); });
  });
}
function close(server) {
  return server?.listening ? new Promise(ok => {
    server.close(ok);
    server.closeAllConnections();
  }) : undefined;
}
function collect(target, req) {
  target.push({ path: req.url, method: req.method, hasSID: Boolean(req.headers['x-ftl-sid']) });
}
async function until(fn, timeout = 12000) {
  const end = Date.now() + timeout;
  do {
    const value = await fn();
    if (value) return value;
    await wait(100);
  } while (Date.now() < end);
  throw Error('Timed out waiting for HTTPS test evidence');
}
try {
  await mkdir(out, { recursive: true });
  await copyFile(resolve(process.env.PIHOLE_ARCHIVE ?? 'dist/' + id + '.tgz'), archive);
  const bytes = await readFile(archive);
  await exec('openssl', ['req', '-new', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', join(root, 'key.pem'), '-out', join(root, 'cert.pem'), '-days', '1',
    '-subj', '/CN=Disposable Control Pi-hole TLS test', '-addext', 'subjectAltName=IP:' + host]);
  plain = createHttp((req, res) => {
    collect(httpRequests, req);
    res.writeHead(404, { 'Content-Length': '0' });
    res.end();
  });
  untrusted = createHttps({ key: await readFile(join(root, 'key.pem')), cert: await readFile(join(root, 'cert.pem')) }, (req, res) => {
    collect(tlsRequests, req);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"blocking":"enabled","timer":null}');
  });
  untrusted.on('tlsClientError', err => tlsErrors.push(err.code ?? String(err)));
  const plainPort = await listen(plain);
  const tlsPort = await listen(untrusted);
  bar = await startServer({ dataDir: join(root, 'bar'), port: 0, firmware: '1.5.1', allowLocal: [plainPort, tlsPort] });
  assert.equal(bar.apiVersion, '27.16.0');
  await exec(process.execPath, [resolve('node_modules/@busy-app/cli/dist/index.js'), 'app', 'install', archive,
    '--addr', new URL(bar.url).host], { timeout: 45000 });
  async function req(path, method = 'GET', body) {
    const r = await fetch(bar.url + path, { method, signal: AbortSignal.timeout(6000),
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    assert.ok(r.ok, method + ' ' + path + ' ' + r.status);
    return r;
  }
  async function configure(address, password, plain_http) {
    const route = '/api/apps/settings?app_id=' + id;
    const cfg = await (await req(route)).json();
    await req(route, 'PUT', { version: cfg.version, values: { address, password, plain_http } });
    await req('/api/apps/launch?app_id=' + id, 'POST');
  }
  async function screen(d = 0) {
    return Buffer.from(await (await req('/api/screen?display=' + d)).text(), 'base64');
  }
  async function frames(label) {
    for (const [i, d] of ['front', 'back'].entries()) {
      await writeFile(join(out, label + '-' + d + '.png'), encodeScreenPng(d, await screen(i)));
    }
  }
  async function logs() {
    return (await barLog(bar.port)).lines ?? [];
  }
  async function quit() {
    await req('/api/apps/quit', 'POST');
    await wait(650);
  }

  // The control makes a known 'NOT PI-HOLE' front frame without relying on OCR
  // or using real Pi-hole credentials. Only the ephemeral host port is allowed.
  await configure('http://' + host + ':' + plainPort + '/proxy/admin/', '', true);
  await until(() => httpRequests.length);
  await wait(1100);
  const notPihole = await screen();
  await frames('01-http-404-control');
  await quit();
  assert.notDeepEqual(await screen(), notPihole, 'The reference frame must be gone before the HTTPS launch');

  // A fixed public, credential-free HTTPS origin: exact app must receive an
  // HTTP response and reach the same NOT PI-HOLE display, not report OFFLINE.
  // This is a trust/transport positive, not evidence for a real Pi-hole API.
  const positiveStart = Date.now();
  await configure('https://example.com', '', false);
  await until(async () => (await screen()).equals(notPihole));
  assert.equal((await logs()).filter(e => e.time >= positiveStart && e.text.includes('example.com') &&
    /failed with|denied|refused/.test(e.text)).length, 0);
  await frames('02-public-trusted-https');
  await quit();

  const negativeStart = Date.now();
  await configure('https://' + host + ':' + tlsPort + '/proxy/admin/', 'synthetic-only', false);
  await until(async () => (await logs()).some(e => e.time >= negativeStart && e.text.includes('/proxy/api/dns/blocking') &&
    e.text.includes('Failed to establish TLS connection')));
  await wait(650);
  assert.ok(tlsErrors.length, 'self-signed origin did not observe a TLS handshake failure');
  assert.equal(tlsErrors.some(e => e === 'ERR_SSL_HTTP_REQUEST'), false, 'HTTPS should never fall back to plaintext');
  assert.equal(tlsRequests.length, 0, 'Self-signed origin must not receive application HTTP or credentials');
  assert.equal(httpRequests.length, 1, 'Only the explicit HTTP control should have reached HTTP');
  assert.deepEqual(httpRequests[0], { path: '/proxy/api/dns/blocking', method: 'GET', hasSID: false });
  assert.notDeepEqual(await screen(), notPihole);
  await frames('03-local-untrusted-https');
  await quit();

  const report = {
    firmware: '1.5.1', api: bar.apiVersion,
    archiveSHA256: createHash('sha256').update(bytes).digest('hex'),
    trustedPublicOrigin: 'NOT PI-HOLE (equal to controlled HTTP 404; no credentials)',
    selfSignedFixture: 'TLS handshake failed with no HTTP request, login or downgrade',
    physicalBar: 'Not tested by this fixture'
  };
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  await bar?.stop();
  await Promise.all([close(plain), close(untrusted)]);
  await rm(root, { recursive: true, force: true });
}
