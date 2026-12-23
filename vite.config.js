import { defineConfig } from 'vite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SW_BUILD_ID_PLACEHOLDER = '__VEIN_BUILD_ID__';

function readAppVersion() {
  let gradleVersion = null;
  try {
    const gradle = fs.readFileSync(path.join(ROOT_DIR, 'android/app/build.gradle'), 'utf8');
    const match = gradle.match(/versionName\s+"([^"]+)"/);
    if (match?.[1]) gradleVersion = match[1];
  } catch (_) {}
  let pkgVersion = null;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    if (pkg?.version) pkgVersion = String(pkg.version);
  } catch (_) {}

  if (gradleVersion && pkgVersion && gradleVersion !== pkgVersion) {
    throw new Error(
      `Version mismatch: android/app/build.gradle versionName (${gradleVersion}) != package.json version (${pkgVersion})`
    );
  }

  const version = gradleVersion || pkgVersion;
  if (!version) {
    throw new Error('App version could not be read from android/app/build.gradle or package.json');
  }
  return version;
}

function computeBuildId(version, outDir, swSource) {
  const hash = crypto.createHash('sha256');
  hash.update(version);
  hash.update(swSource);
  const visit = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(outDir, full);
      if (entry.isDirectory()) {
        visit(full);
      } else if (rel !== 'sw.js') {
        try {
          const stat = fs.statSync(full);
          hash.update(`${rel}:${stat.size}`);
        } catch (_) {}
      }
    }
  };
  visit(outDir);
  return `${version}-${hash.digest('hex').slice(0, 12)}`;
}

function serviceWorkerBuildIdPlugin(version) {
  let outDir = path.join(ROOT_DIR, 'dist');
  return {
    name: 'vein-sw-build-id',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const source = fs.readFileSync(swPath, 'utf8');
      if (!source.includes(SW_BUILD_ID_PLACEHOLDER)) {
        this.warn(`sw.js enthält keinen ${SW_BUILD_ID_PLACEHOLDER}-Platzhalter; Cache-Version bleibt unverändert.`);
        return;
      }
      const buildId = computeBuildId(version, outDir, source);
      const replaced = source.split(SW_BUILD_ID_PLACEHOLDER).join(JSON.stringify(buildId));
      fs.writeFileSync(swPath, replaced);
    }
  };
}

function readAppBuildNumber() {
  try {
    const gradle = fs.readFileSync(path.resolve(__dirname, 'android/app/build.gradle'), 'utf8');
    const match = gradle.match(/versionCode\s+(\d+)/);
    if (match && match[1]) return match[1];
  } catch {
    // Fallback
  }
  return '0';
}

export default defineConfig(() => {
  const appVersion = readAppVersion();
  const appBuild = readAppBuildNumber();
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD__: JSON.stringify(appBuild)
    },
    plugins: [serviceWorkerBuildIdPlugin(appVersion)],
    server: {
      port: 3000,
      open: false,
      host: process.env.VITE_DEV_HOST === 'true' ? true : 'localhost'
    }
  };
});
