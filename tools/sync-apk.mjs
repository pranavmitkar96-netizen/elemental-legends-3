#!/usr/bin/env node
// ============================================================
// sync-apk.mjs — keep the website's APK download in step with builds
//
//   node tools/sync-apk.mjs           copy latest APKs into docs/ and
//                                     rewrite version / size / SHA-256 /
//                                     download URLs in docs/index.html
//   node tools/sync-apk.mjs --check   verify docs/ matches index.html
//                                     (used by CI; exits 1 on mismatch)
//
// Runs automatically at the end of android-app/build-apk.sh.
// ============================================================
import { readFileSync, writeFileSync, copyFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'android-app', 'dist');
const DOCS = join(ROOT, 'docs');
const HTML = join(DOCS, 'index.html');
const CHECK = process.argv.includes('--check');

const RELEASE_APK = 'ElementalLegends3.apk';
const DEBUG_APK = 'ElementalLegends3-Debug.apk';

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}
function mb(bytes) {
  return (bytes / 1048576).toFixed(2) + ' MB';
}
function commas(n) {
  return n.toLocaleString('en-US');
}
function fail(msg) {
  console.error('sync-apk: ERROR ' + msg);
  process.exit(1);
}

function readApkVersion(apk) {
  try {
    const out = execFileSync('aapt', ['dump', 'badging', apk], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/versionName='([^']+)'/);
    if (m) return m[1];
  } catch { /* aapt not available */ }
  try {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    return pkg.version || '1.0.0';
  } catch { /* noop */ }
  return '1.0.0';
}

function parseIndex(html) {
  const sizeMatch = html.match(/data-size="(\d+)"/);
  const shaMatch = html.match(/id="apk-sha">([0-9a-f]{64})</);
  const verMatch = html.match(/id="apk-version">(\d+\.\d+\.\d+)/);
  const debugMatch = html.match(/Debug APK SHA-256: <code>([0-9a-f]{8})…([0-9a-f]{6})/);
  const tagMatch = html.match(/releases\/tag\/(v[\d.]+)/);
  if (!sizeMatch) fail('could not find data-size in docs/index.html');
  if (!shaMatch) fail('could not find #apk-sha in docs/index.html');
  return {
    bytes: Number(sizeMatch[1]),
    sha: shaMatch[1],
    version: verMatch ? verMatch[1] : null,
    debugPrefix: debugMatch ? debugMatch[1] : null,
    debugSuffix: debugMatch ? debugMatch[2] : null,
    tag: tagMatch ? tagMatch[1] : null,
  };
}

const releaseSrc = join(DIST, RELEASE_APK);
const debugSrc = join(DIST, DEBUG_APK);
if (!existsSync(releaseSrc)) fail(`missing ${releaseSrc} — build it first (android-app/build-apk.sh)`);

const releaseBytes = statSync(releaseSrc).size;
const releaseSha = sha256(releaseSrc);
const debugSha = existsSync(debugSrc) ? sha256(debugSrc) : null;
const version = readApkVersion(releaseSrc);

if (CHECK) {
  if (!existsSync(HTML)) fail('docs/index.html not found');
  const html = readFileSync(HTML, 'utf8');
  const parsed = parseIndex(html);
  const releaseDoc = join(DOCS, RELEASE_APK);
  const problems = [];
  if (!existsSync(releaseDoc)) problems.push(`${RELEASE_APK} missing from docs/`);
  else if (statSync(releaseDoc).size !== parsed.bytes) problems.push(`docs/${RELEASE_APK} is ${statSync(releaseDoc).size} bytes, index.html says ${parsed.bytes}`);
  else if (sha256(releaseDoc) !== parsed.sha) problems.push(`docs/${RELEASE_APK} SHA-256 does not match the published checksum`);
  if (parsed.bytes !== releaseBytes) problems.push(`dist APK (${releaseBytes} bytes) differs from website (${parsed.bytes}) — run node tools/sync-apk.mjs`);
  if (parsed.sha !== releaseSha) problems.push('dist APK SHA-256 differs from website checksum — run node tools/sync-apk.mjs');
  if (parsed.version && parsed.version !== version) problems.push(`version mismatch: site ${parsed.version} vs APK ${version}`);
  if (problems.length) {
    console.error('sync-apk: CHECK FAILED');
    problems.forEach((p) => console.error('  - ' + p));
    process.exit(1);
  }
  console.log(`sync-apk: CHECK OK — ${RELEASE_APK} v${version}, ${commas(releaseBytes)} bytes, sha256 ${releaseSha.slice(0, 12)}…`);
  process.exit(0);
}

/* ---- write mode ---- */
if (!existsSync(HTML)) fail('docs/index.html not found');
const html = readFileSync(HTML, 'utf8');
const old = parseIndex(html);
let out = html;

/* 1. byte size + formatted size */
out = out.replace(/data-size="\d+"/g, `data-size="${releaseBytes}"`);
out = out.replace(/\b\d{1,3}(?:,\d{3})+ bytes\b/g, `${commas(releaseBytes)} bytes`);
if (old.bytes !== releaseBytes) {
  out = out.replace(/\b\d+\.\d{2} MB\b/g, mb(releaseBytes));
}

/* 2. release SHA-256 */
out = out.replace(/id="apk-sha">[0-9a-f]{64}</, `id="apk-sha">${releaseSha}<`);

/* 3. debug SHA-256 (abbreviated on the page) */
if (debugSha) {
  out = out.replace(
    /Debug APK SHA-256: <code>[0-9a-f]{8}…[0-9a-f]{6}/,
    `Debug APK SHA-256: <code>${debugSha.slice(0, 8)}…${debugSha.slice(-6)}`
  );
}

/* 4. version + release URLs when the version changed */
if (old.version && old.version !== version) {
  out = out.replace(/id="apk-version">\d+\.\d+\.\d+/, `id="apk-version">${version}`);
  if (old.tag && old.tag !== `v${version}`) {
    out = out.replace(new RegExp(`v${old.tag.slice(1).replace(/\./g, '\\.')}(?![\\d.])`, 'g'), `v${version}`);
  }
  console.log(`sync-apk: version changed ${old.version} → ${version} — create a GitHub release tagged v${version} so the download URL resolves`);
}

/* 5. copy the APKs into docs/ (idempotent) */
copyFileSync(releaseSrc, join(DOCS, RELEASE_APK));
if (debugSha && existsSync(debugSrc)) copyFileSync(debugSrc, join(DOCS, DEBUG_APK));

/* 6. write index.html only if something changed */
if (out !== html) {
  writeFileSync(HTML, out);
  console.log('sync-apk: docs/index.html updated (version, size, SHA-256, download link)');
} else {
  console.log('sync-apk: docs/index.html already up to date');
}

/* 7. verify the copies landed byte-identical */
for (const f of [RELEASE_APK, DEBUG_APK]) {
  const src = join(DIST, f);
  const dst = join(DOCS, f);
  if (!existsSync(src)) continue;
  if (sha256(src) !== sha256(dst)) fail(`${f} copy verification failed`);
}
console.log(`sync-apk: OK — ${RELEASE_APK} v${version} (${commas(releaseBytes)} bytes, sha256 ${releaseSha.slice(0, 12)}…) synced into docs/`);

/* 8. refresh the GitHub release asset so the mirror link never goes stale */
if (!process.argv.includes('--no-release')) {
  try {
    const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const repoMatch = remote.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
    if (repoMatch && existsSync(join(ROOT, '.git'))) {
      execFileSync('gh', ['release', 'upload', `v${version}`, releaseSrc, '--repo', repoMatch[1], '--clobber'], {
        cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      });
      console.log(`sync-apk: GitHub release asset refreshed → releases/tag/v${version}`);
    }
  } catch (e) {
    console.log('sync-apk: note — GitHub release asset not refreshed (' + String(e.message).split('\n')[0] + ')');
    console.log('sync-apk: run: gh release upload v' + version + ' android-app/dist/' + RELEASE_APK + ' --clobber');
  }
}
console.log('sync-apk: commit & push docs/ to republish (GitHub Pages deploys automatically)');
