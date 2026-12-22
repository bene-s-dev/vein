#!/usr/bin/env node
/**
 * Automatisiertes Google Play Deployment für VEIN (com.benelabs.vein)
 * Nutzt die offizielle Google Play Developer API v3 (ohne externe Abhängigkeiten).
 *
 * Beispiele:
 *   node scripts/deploy-play.mjs --check
 *   node scripts/deploy-play.mjs --track internal
 *   node scripts/deploy-play.mjs --track internal --status draft
 *   node scripts/deploy-play.mjs --track production --status draft --yes
 *   node scripts/deploy-play.mjs --track production --status completed --notes "Fehlerbehebungen und Performance-Verbesserungen"
 *
 * NPM-Skripte:
 *   npm run android:deploy:prod       -> Production-Track als --status draft (sicherer Standard)
 *   npm run android:deploy:prod:live  -> Production-Track als --status completed (Live-Rollout, Bestätigung nötig)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const API_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3';
const UPLOAD_BASE = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const ALLOWED_TRACKS = ['internal', 'alpha', 'beta', 'production'];
const ALLOWED_STATUSES = ['completed', 'draft', 'halted', 'inProgress'];

function parseArgs(argv) {
  const opts = {
    packageName: 'com.benelabs.vein',
    keyFile: process.env.GOOGLE_PLAY_KEY_FILE || path.join(ROOT_DIR, 'android', 'play-service-account.json'),
    aabFile: path.join(ROOT_DIR, 'android', 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab'),
    track: 'internal',
    status: 'completed',
    statusExplicit: false,
    notes: '',
    lang: 'de-DE',
    releaseName: '',
    check: false,
    yes: false,
    allowStaleAab: false,
    userFraction: null,
    changesNotSentForReview: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Option ${arg} erwartet einen Wert.`);
      }
      return argv[++i];
    };

    switch (arg) {
      case '--track':
      case '-t':
        opts.track = next();
        break;
      case '--status':
      case '-s':
        opts.status = next();
        opts.statusExplicit = true;
        break;
      case '--notes':
      case '-n':
        opts.notes = next();
        break;
      case '--lang':
        opts.lang = next();
        break;
      case '--release-name':
        opts.releaseName = next();
        break;
      case '--aab':
        opts.aabFile = path.resolve(ROOT_DIR, next());
        break;
      case '--key':
        opts.keyFile = path.resolve(ROOT_DIR, next());
        break;
      case '--package':
        opts.packageName = next();
        break;
      case '--user-fraction': {
        const raw = next();
        const fraction = Number(raw);
        if (!Number.isFinite(fraction)) {
          throw new Error(`Ungültiger Wert für --user-fraction: ${raw}`);
        }
        opts.userFraction = fraction;
        break;
      }
      case '--check':
        opts.check = true;
        break;
      case '--yes':
      case '-y':
        opts.yes = true;
        break;
      case '--allow-stale-aab':
        opts.allowStaleAab = true;
        break;
      case '--changes-not-sent-for-review':
        opts.changesNotSentForReview = true;
        break;
      case '--help':
      case '-h':
        opts.help = true;
        break;
      default:
        throw new Error(`Unbekannte Option: ${arg}`);
    }
  }

  return opts;
}

function printHelp() {
  console.log(`
Google Play Deploy-Skript für VEIN (com.benelabs.vein)

Verwendung:
  node scripts/deploy-play.mjs [Optionen]

Optionen:
  --check                         Verbindung, Rechte und aktuelle Play-Tracks prüfen (kein Upload, kein Commit)
  -t, --track <name>              Ziel-Track: internal | alpha | beta | production (Standard: internal)
  -s, --status <status>           Release-Status: completed | draft | halted | inProgress (Standard: completed)
  --user-fraction <0..1>          Rollout-Anteil für --status inProgress (z. B. 0.1)
  -n, --notes "<text>"            Versionshinweise (Standard-Sprache: de-DE)
  --lang <bcp47>                  Sprache für Versionshinweise (Standard: de-DE)
  --release-name "<name>"         Optionaler Release-Name (sonst automatisch aus versionName)
  --aab <pfad>                    Pfad zur .aab-Datei (Standard: android/app/build/outputs/bundle/release/app-release.aab)
  --key <pfad>                    Pfad zur Service-Account-JSON (Standard: android/play-service-account.json)
  --package <id>                  Android Package Name (Standard: com.benelabs.vein)
  -y, --yes                       Bestätigung für alpha/beta/production ohne interaktive Rückfrage
  --allow-stale-aab               Frischeprüfung des AAB gegenüber den Quelldateien überspringen (nicht empfohlen)
  --changes-not-sent-for-review   Setzt changesNotSentForReview=true beim Commit
  -h, --help                      Diese Hilfe anzeigen

NPM-Skripte:
  npm run android:deploy:prod       Production-Track als DRAFT veröffentlichen (sicherer Standard)
  npm run android:deploy:prod:live  Production-Track als COMPLETED veröffentlichen (100%-Rollout)
  Zusatzargumente können nach "--" übergeben werden, z. B. "-- --yes" für CI.

Sicherheit:
  - --check lädt nichts hoch und committet nichts. Google Play benötigt zum Lesen der Tracks
    jedoch ein temporäres Edit (Release-Rechte nötig), das das Skript wieder löscht.
  - production erfordert ein explizites --status (z. B. --status draft) sowie eine Bestätigung:
    interaktiv muss der Track-Name eingegeben werden, alternativ --yes (z. B. in CI).
  - alpha/beta/production bestätigen nach einer Release-Vorschau; ohne TTY ist --yes Pflicht.
  - Vor dem Commit werden versionCode-Monotonie und die Übereinstimmung mit dem hochgeladenen AAB geprüft.
`);
}

function validateOptions(opts) {
  if (!ALLOWED_TRACKS.includes(opts.track)) {
    throw new Error(`Ungültiger Track "${opts.track}". Erlaubt: ${ALLOWED_TRACKS.join(', ')}`);
  }
  if (!ALLOWED_STATUSES.includes(opts.status)) {
    throw new Error(`Ungültiger Status "${opts.status}". Erlaubt: ${ALLOWED_STATUSES.join(', ')}`);
  }
  if (opts.userFraction != null) {
    if (!Number.isFinite(opts.userFraction) || opts.userFraction <= 0 || opts.userFraction >= 1) {
      throw new Error('--user-fraction muss eine Zahl größer 0 und kleiner 1 sein (z. B. 0.1).');
    }
    if (opts.status !== 'inProgress') {
      throw new Error('--user-fraction ist nur mit --status inProgress erlaubt.');
    }
  }
  if (opts.status === 'inProgress' && opts.userFraction == null) {
    throw new Error('--status inProgress erfordert --user-fraction (z. B. 0.1).');
  }
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(opts.packageName)) {
    throw new Error(`Ungültiger Package-Name: ${opts.packageName}`);
  }
  if (!opts.check && opts.track === 'production' && !opts.statusExplicit) {
    throw new Error(
      'Für den Production-Track muss --status explizit angegeben werden (z. B. --status draft oder --status completed).'
    );
  }
  if (!opts.check && opts.track !== 'internal' && !opts.yes && !process.stdin.isTTY) {
    throw new Error(
      `Track "${opts.track}" erfordert eine Bestätigung. In nicht-interaktiver Umgebung bitte --yes übergeben.`
    );
  }
}

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: SCOPE,
      aud: serviceAccount.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer
    .sign(serviceAccount.private_key)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const assertion = `${signingInput}.${signature}`;
  const tokenUri = serviceAccount.token_uri || 'https://oauth2.googleapis.com/token';

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth-Token fehlgeschlagen (${res.status}): ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function playRequest(token, url, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    body,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    const msg = json?.error?.message || text || `HTTP ${res.status}`;
    const err = new Error(`Google Play API Fehler (${res.status}): ${msg}`);
    err.status = res.status;
    err.details = json;
    throw err;
  }

  return json;
}

function readGradleVersion() {
  try {
    const gradlePath = path.join(ROOT_DIR, 'android', 'app', 'build.gradle');
    const content = fs.readFileSync(gradlePath, 'utf8');
    const codeMatch = content.match(/versionCode\s+(\d+)/);
    const nameMatch = content.match(/versionName\s+"([^"]+)"/);
    return {
      versionCode: codeMatch ? Number(codeMatch[1]) : null,
      versionName: nameMatch ? nameMatch[1] : null,
    };
  } catch {
    return { versionCode: null, versionName: null };
  }
}

function readPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    return pkg?.version ? String(pkg.version) : null;
  } catch {
    return null;
  }
}

function validateServiceAccount(serviceAccount) {
  if (!serviceAccount || typeof serviceAccount !== 'object') {
    throw new Error('Service-Account-JSON enthält kein gültiges Objekt.');
  }
  if (serviceAccount.type && serviceAccount.type !== 'service_account') {
    throw new Error(`Ungültiges Service-Account-JSON (type=${serviceAccount.type}).`);
  }
  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('Service-Account-JSON unvollständig (client_email/private_key fehlt).');
  }
}

function warnIfLoosePermissions(filePath, label) {
  try {
    const mode = fs.statSync(filePath).mode & 0o777;
    if (mode & 0o077) {
      console.warn(
        `⚠️  ${label} ist für Gruppe/Andere zugänglich (${mode.toString(8)}). Empfohlen: chmod 600 ${path.relative(ROOT_DIR, filePath)}`
      );
    }
  } catch (_) {}
}

function collectLatestSourceMtime() {
  let newest = { mtimeMs: 0, file: null };
  const visit = (p) => {
    if (/\.test\.[cm]?[jt]sx?$/.test(p)) return;
    let stat;
    try {
      stat = fs.statSync(p);
    } catch (_) {
      return;
    }
    if (stat.isDirectory()) {
      let entries;
      try {
        entries = fs.readdirSync(p);
      } catch (_) {
        return;
      }
      for (const entry of entries) visit(path.join(p, entry));
    } else if (stat.mtimeMs > newest.mtimeMs) {
      newest = { mtimeMs: stat.mtimeMs, file: p };
    }
  };
  for (const rel of ['src', 'public', 'index.html', 'vite.config.js', 'package.json', 'android/app/build.gradle']) {
    visit(path.join(ROOT_DIR, rel));
  }
  return newest;
}

function printTracks(tracks) {
  if (tracks.length === 0) {
    console.log('ℹ️  Noch keine Tracks/Releases in der Play Console vorhanden.');
    return;
  }
  console.log('\nAktuelle Tracks in der Google Play Console:');
  for (const t of tracks) {
    const summary = (t.releases || [])
      .map((r) => `${r.name || 'ohne Namen'} [status=${r.status}, versionCodes=${(r.versionCodes || []).join(',') || '-'}]`)
      .join(' | ');
    console.log(`  - ${t.track}: ${summary || '(leer)'}`);
  }
}

function getExistingVersionCodes(tracks) {
  const codes = [];
  for (const track of tracks) {
    for (const release of track.releases || []) {
      for (const code of release.versionCodes || []) {
        const num = Number(code);
        if (Number.isFinite(num)) codes.push(num);
      }
    }
  }
  return codes;
}

async function confirmRelease(opts) {
  if (opts.track === 'internal') return;
  if (opts.yes) {
    console.log(`✅ Bestätigung für Track "${opts.track}" via --yes.`);
    return;
  }
  if (!process.stdin.isTTY) {
    throw new Error(`Track "${opts.track}" erfordert eine Bestätigung. Bitte --yes übergeben.`);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`Zum Veröffentlichen im Track "${opts.track}" bitte "${opts.track}" eingeben: `)).trim();
    if (answer !== opts.track) {
      throw new Error('Bestätigung abgebrochen.');
    }
  } finally {
    rl.close();
  }
}

async function verifyCommitLanded(token, encodedPackage, track, versionCode) {
  let probeEditId = null;
  try {
    const probeEdit = await playRequest(token, `${API_BASE}/applications/${encodedPackage}/edits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    probeEditId = probeEdit.id;
    const trackRes = await playRequest(
      token,
      `${API_BASE}/applications/${encodedPackage}/edits/${probeEditId}/tracks/${encodeURIComponent(track)}`
    );
    return (trackRes?.releases || []).some((release) =>
      (release.versionCodes || []).map(String).includes(String(versionCode))
    );
  } catch (_) {
    return false;
  } finally {
    if (probeEditId) {
      await playRequest(token, `${API_BASE}/applications/${encodedPackage}/edits/${probeEditId}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }
  validateOptions(opts);

  if (!fs.existsSync(opts.keyFile)) {
    throw new Error(`Service-Account-JSON nicht gefunden: ${opts.keyFile}`);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(opts.keyFile, 'utf8'));
  validateServiceAccount(serviceAccount);
  warnIfLoosePermissions(opts.keyFile, 'Service-Account-JSON');

  const gradleVer = readGradleVersion();
  const pkgVersion = readPackageVersion();

  console.log(`🔑 Authentifiziere als ${serviceAccount.client_email} …`);
  const token = await getAccessToken(serviceAccount);

  const pkg = encodeURIComponent(opts.packageName);
  const edit = await playRequest(token, `${API_BASE}/applications/${pkg}/edits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const editId = edit.id;
  console.log(`📝 Play-Edit geöffnet (ID: ${editId})`);

  let committed = false;
  let commitAttempted = false;
  let uploadedVersionCode = null;
  let editDeleted = false;

  const deleteEdit = async () => {
    if (editDeleted || committed) return;
    editDeleted = true;
    await playRequest(token, `${API_BASE}/applications/${pkg}/edits/${editId}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  try {
    const tracksRes = await playRequest(
      token,
      `${API_BASE}/applications/${pkg}/edits/${editId}/tracks`
    );
    const tracks = tracksRes?.tracks || [];

    if (opts.check) {
      console.log(`✅ Verbindung & Berechtigungen für ${opts.packageName} funktionieren!`);
      if (gradleVer.versionName || gradleVer.versionCode != null) {
        console.log(`ℹ️  Lokale Version: ${gradleVer.versionName || '?'} (versionCode ${gradleVer.versionCode ?? '?'})`);
      }
      const aabExists = fs.existsSync(opts.aabFile);
      console.log(`ℹ️  AAB ${aabExists ? 'vorhanden' : 'nicht gefunden'}: ${path.relative(ROOT_DIR, opts.aabFile)}`);
      printTracks(tracks);
      return;
    }

    if (gradleVer.versionName && pkgVersion && gradleVer.versionName !== pkgVersion) {
      throw new Error(
        `Versionsabweichung: package.json (${pkgVersion}) != android/app/build.gradle versionName (${gradleVer.versionName}).`
      );
    }

    if (!fs.existsSync(opts.aabFile)) {
      let hint = '';
      const unsignedPath = opts.aabFile.replace(/app-release\.aab$/, 'app-release-unsigned.aab');
      if (unsignedPath !== opts.aabFile && fs.existsSync(unsignedPath)) {
        hint = `\nHinweis: Es existiert ein unsigniertes Bundle (${path.relative(ROOT_DIR, unsignedPath)}). Prüfe android/keystore.properties und das Release-Signing.`;
      }
      throw new Error(
        `App-Bundle nicht gefunden: ${opts.aabFile}${hint}\nBitte zuerst "npm run android:aab" ausführen.`
      );
    }

    const stat = fs.statSync(opts.aabFile);
    const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
    const aabBuffer = fs.readFileSync(opts.aabFile);
    const aabSha256 = crypto.createHash('sha256').update(aabBuffer).digest('hex');

    const latestSource = collectLatestSourceMtime();
    if (!opts.allowStaleAab && latestSource.file && latestSource.mtimeMs > stat.mtimeMs + 1000) {
      const rel = path.relative(ROOT_DIR, latestSource.file);
      throw new Error(
        `AAB ist älter als die Quelldatei ${rel} (${new Date(latestSource.mtimeMs).toISOString()}). Bitte neu bauen oder --allow-stale-aab übergeben.`
      );
    }

    if (gradleVer.versionCode == null) {
      throw new Error('versionCode konnte nicht aus android/app/build.gradle gelesen werden.');
    }

    const existingCodes = getExistingVersionCodes(tracks);
    const maxExisting = existingCodes.length ? Math.max(...existingCodes) : 0;
    if (gradleVer.versionCode <= maxExisting) {
      throw new Error(
        `versionCode ${gradleVer.versionCode} ist nicht höher als der höchste bereits in Play vorhandene versionCode ${maxExisting}. Bitte versionCode in android/app/build.gradle erhöhen und neu bauen.`
      );
    }

    const targetTrack = tracks.find((t) => t.track === opts.track);
    console.log('\n📋 Release-Plan:');
    console.log(`   Package: ${opts.packageName}`);
    console.log(`   Track: ${opts.track}`);
    console.log(`   Status: ${opts.status}${opts.userFraction != null ? ` (userFraction=${opts.userFraction})` : ''}`);
    console.log(`   Version: ${gradleVer.versionName || '?'} (versionCode ${gradleVer.versionCode})`);
    console.log(`   AAB: ${path.relative(ROOT_DIR, opts.aabFile)} (${sizeMb} MB, sha256 ${aabSha256.slice(0, 12)}…)`);
    if (targetTrack && (targetTrack.releases || []).length) {
      console.log('   Bestehende Releases im Ziel-Track (werden durch dieses Release ersetzt):');
      for (const r of targetTrack.releases) {
        console.log(
          `     - ${r.name || 'ohne Namen'} [status=${r.status}, versionCodes=${(r.versionCodes || []).join(',') || '-'}]`
        );
      }
    }
    console.log('');

    await confirmRelease(opts);

    console.log(`📦 Lade AAB hoch (${sizeMb} MB): ${path.relative(ROOT_DIR, opts.aabFile)}`);

    const bundle = await playRequest(
      token,
      `${UPLOAD_BASE}/applications/${pkg}/edits/${editId}/bundles?uploadType=media`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(aabBuffer.length),
        },
        body: aabBuffer,
      }
    );

    uploadedVersionCode = Number(bundle.versionCode);
    if (!Number.isFinite(uploadedVersionCode)) {
      throw new Error('Google Play hat keinen gültigen versionCode für das hochgeladene Bundle zurückgegeben.');
    }
    if (uploadedVersionCode !== gradleVer.versionCode) {
      throw new Error(
        `VersionCode-Mismatch: android/app/build.gradle (${gradleVer.versionCode}) != hochgeladenes AAB (${uploadedVersionCode}). Wurde das AAB nach der Versionsänderung neu gebaut?`
      );
    }
    if (uploadedVersionCode <= maxExisting) {
      throw new Error(
        `Hochgeladener versionCode ${uploadedVersionCode} ist nicht höher als der höchste vorhandene versionCode ${maxExisting}.`
      );
    }
    if (bundle.sha256 && String(bundle.sha256).toLowerCase() !== aabSha256) {
      console.warn(
        `⚠️  Google-Play-sha256 (${String(bundle.sha256).slice(0, 12)}…) weicht von lokaler AAB-Prüfsumme (${aabSha256.slice(0, 12)}…) ab.`
      );
    }
    console.log(`✅ AAB hochgeladen — versionCode: ${uploadedVersionCode} (sha256: ${String(bundle.sha256 || aabSha256).slice(0, 12)}…)`);

    const release = {
      name: opts.releaseName || (gradleVer.versionName ? `${gradleVer.versionName} (${uploadedVersionCode})` : String(uploadedVersionCode)),
      versionCodes: [String(uploadedVersionCode)],
      status: opts.status,
    };
    if (opts.status === 'inProgress') {
      release.userFraction = opts.userFraction;
    }
    if (opts.notes) {
      release.releaseNotes = [{ language: opts.lang, text: opts.notes }];
    }

    console.log(`🚀 Weise Release dem Track "${opts.track}" zu (status: ${opts.status}) …`);
    await playRequest(
      token,
      `${API_BASE}/applications/${pkg}/edits/${editId}/tracks/${encodeURIComponent(opts.track)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track: opts.track,
          releases: [release],
        }),
      }
    );

    const commitQuery = opts.changesNotSentForReview ? '?changesNotSentForReview=true' : '';
    console.log('💾 Committe Änderungen in der Google Play Console …');
    commitAttempted = true;
    await playRequest(
      token,
      `${API_BASE}/applications/${pkg}/edits/${editId}:commit${commitQuery}`,
      { method: 'POST' }
    );
    committed = true;

    console.log(`\n🎉 Fertig! ${opts.packageName} (versionCode ${uploadedVersionCode}) wurde in Track "${opts.track}" (${opts.status}) veröffentlicht.`);
  } catch (err) {
    if (commitAttempted && !committed && uploadedVersionCode != null) {
      console.warn('⚠️  Commit-Antwort fehlgeschlagen. Prüfe, ob das Release bereits committet wurde …');
      const landed = await verifyCommitLanded(token, pkg, opts.track, uploadedVersionCode);
      if (landed) {
        committed = true;
        console.log(
          `\n⚠️  Commit wurde trotz Fehlerantwort übernommen: ${opts.packageName} (versionCode ${uploadedVersionCode}) ist in Track "${opts.track}" (${opts.status}).`
        );
        console.log(`Ursprünglicher Fehler: ${err.message}`);
        return;
      }
    }

    console.error(`\n❌ ${err.message}`);
    if (String(err.message).includes('draft')) {
      console.error('💡 Tipp: Falls die App noch im Entwurfsstatus ist, starte den Upload mit "--status draft".');
    } else if (String(err.message).includes('already been used') || String(err.message).includes('Version code')) {
      console.error('💡 Tipp: Erhöhe "versionCode" in android/app/build.gradle und baue das AAB neu.');
    } else if (err.status === 403) {
      console.error('💡 Tipp: Prüfe in der Google Play Console unter "Nutzer und Berechtigungen", ob der Service Account Release-Rechte für com.benelabs.vein hat (Änderungen brauchen manchmal einige Minuten).');
    }
    process.exitCode = 1;
  } finally {
    if (!committed) {
      await deleteEdit();
    }
  }
}

main().catch((err) => {
  console.error(`❌ ${err.message}`);
  process.exit(1);
});
