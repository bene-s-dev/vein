import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';

function readAppVersion() {
  try {
    const gradle = fs.readFileSync(path.resolve('./android/app/build.gradle'), 'utf8');
    const match = gradle.match(/versionName\s+"([^"]+)"/);
    if (match?.[1]) return match[1];
  } catch (_) {}
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve('./package.json'), 'utf8'));
    if (pkg?.version) return pkg.version;
  } catch (_) {}
  return '1.0.5';
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(readAppVersion())
  },
  server: {
    port: 3000,
    open: false,
    host: process.env.VITE_DEV_HOST === 'true' ? true : 'localhost'
  }
});
