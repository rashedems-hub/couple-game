// Copies the web game (kept at the repo root so the PWA keeps working)
// into www/, which Capacitor bundles into the iOS and Android apps.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const FILES = [
  'index.html',
  'manifest.json',
  'service-worker.js',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'stats.html',
  'privacy.html',
];
// مجلدات تنسخ كاملة (صور لعبة «إيش طلع لي؟»)
const DIRS = ['assets'];

rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of FILES) cpSync(f, `www/${f}`);
for (const d of DIRS) cpSync(d, `www/${d}`, { recursive: true });
console.log(`Copied ${FILES.length} files to www/`);
