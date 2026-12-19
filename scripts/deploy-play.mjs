#!/usr/bin/env node
/**
 * Automatisiertes Google Play Deployment für VEIN (com.benelabs.vein)
 * Nutzt die offizielle Google Play Developer API v3 (ohne externe Abhängigkeiten).
 *
 * Beispiele:
 *   node scripts/deploy-play.mjs --check
 *   node scripts/deploy-play.mjs --track internal
 *   node scripts/deploy-play.mjs --track internal --status draft
 *   node scripts/deploy-play.mjs --track production --notes "Fehlerbehebungen und Performance-Verbesserungen"
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const API_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3';
const UPLOAD_BASE = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

function parseArgs(argv) {
  const opts = {
    packageName: 'com.benelabs.vein',
    keyFile: process.env.GOOGLE_PLAY_KEY_FILE || path.join(ROOT_DIR, 'android', 'play-service-account.json'),
    aabFile: path.join(ROOT_DIR, 'android', 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab'),
    track: 'internal',
    status: 'completed',
    notes: '',
    lang: 'de-DE',
    releaseName: '',
    check: false,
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
      case '--check':
        opts.check = true;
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
  --check                         Verbindung, Rechte und aktuelle Play-Tracks prüfen (kein Upload)
  -t, --track <name>              Ziel-Track: internal | alpha | beta | production (Standard: internal)
  -s, --status <status>           Release-Status: completed | draft | halted | inProgress (Standard: completed)
  -n, --notes "<text>"            Versionshinweise (Standard-Sprache: de-DE)
  --lang <bcp47>                  Sprache für Versionshinweise (Standard: de-DE)
  --release-name "<name>"         Optionaler Release-Name (sonst automatisch aus versionName)
  --aab <pfad>                    Pfad zur .aab-Datei (Standard: android/app/build/outputs/bundle/release/app-release.aab)
  --key <pfad>                    Pfad zur Service-Account-JSON (Standard: android/play-service-account.json)
  --package <id>                  Android Package Name (Standard: com.benelabs.vein)
  --changes-not-sent-for-review   Setzt changesNotSentForReview=true beim Commit
  -h, --help                      Diese Hilfe anzeigen
`);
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

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  if (!fs.existsSync(opts.keyFile)) {
    throw new Error(`Service-Account-JSON nicht gefunden: ${opts.keyFile}`);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(opts.keyFile, 'utf8'));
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
  try {
    if (opts.check) {
      const tracksRes = await playRequest(
        token,
        `${API_BASE}/applications/${pkg}/edits/${editId}/tracks`
      );
      const tracks = tracksRes?.tracks || [];
      console.log(`✅ Verbindung & Berechtigungen für ${opts.packageName} funktionieren!`);
      if (tracks.length === 0) {
        console.log('ℹ️  Noch keine Tracks/Releases in der Play Console vorhanden.');
      } else {
        console.log('\nAktuelle Tracks in der Google Play Console:');
        for (const t of tracks) {
          const summary = (t.releases || [])
            .map((r) => `${r.name || 'ohne Namen'} [status=${r.status}, versionCodes=${(r.versionCodes || []).join(',') || '-'}]`)
            .join(' | ');
          console.log(`  - ${t.track}: ${summary || '(leer)'}`);
        }
      }
      return;
    }

    if (!fs.existsSync(opts.aabFile)) {
      throw new Error(
        `App-Bundle nicht gefunden: ${opts.aabFile}\nBitte zuerst "npm run android:aab" ausführen.`
      );
    }

    const stat = fs.statSync(opts.aabFile);
    const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
    console.log(`📦 Lade AAB hoch (${sizeMb} MB): ${path.relative(ROOT_DIR, opts.aabFile)}`);

    const aabBuffer = fs.readFileSync(opts.aabFile);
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

    const versionCode = String(bundle.versionCode);
    console.log(`✅ AAB hochgeladen — versionCode: ${versionCode} (sha256: ${bundle.sha256?.slice(0, 12)}…)`);

    const gradleVer = readGradleVersion();
    const release = {
      name: opts.releaseName || (gradleVer.versionName ? `${gradleVer.versionName} (${versionCode})` : versionCode),
      versionCodes: [versionCode],
      status: opts.status,
    };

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
    await playRequest(
      token,
      `${API_BASE}/applications/${pkg}/edits/${editId}:commit${commitQuery}`,
      { method: 'POST' }
    );
    committed = true;

    console.log(`\n🎉 Fertig! ${opts.packageName} (versionCode ${versionCode}) wurde in Track "${opts.track}" (${opts.status}) veröffentlicht.`);
  } catch (err) {
    if (!committed) {
      await playRequest(token, `${API_BASE}/applications/${pkg}/edits/${editId}`, {
        method: 'DELETE',
      }).catch(() => {});
    }

    console.error(`\n❌ ${err.message}`);
    if (String(err.message).includes('draft')) {
      console.error('💡 Tipp: Falls die App noch im Entwurfsstatus ist, starte den Upload mit "--status draft".');
    } else if (String(err.message).includes('already been used') || String(err.message).includes('Version code')) {
      console.error('💡 Tipp: Erhöhe "versionCode" in android/app/build.gradle und baue das AAB neu.');
    } else if (err.status === 403) {
      console.error('💡 Tipp: Prüfe in der Google Play Console unter "Nutzer und Berechtigungen", ob der Service Account Release-Rechte für com.benelabs.vein hat (Änderungen brauchen manchmal einige Minuten).');
    }
    process.exit(1);
  } finally {
    if (opts.check && !committed) {
      await playRequest(token, `${API_BASE}/applications/${pkg}/edits/${editId}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error(`❌ ${err.message}`);
  process.exit(1);
});
