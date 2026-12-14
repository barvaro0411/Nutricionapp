const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const distPath = path.resolve(__dirname, '..', 'dist');
const indexPath = path.join(distPath, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error('Error: dist/index.html not found. Run "expo export --platform web" first.');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf-8');

const pwaHeadTags = `
    <!-- PWA & Mobile Web Capabilities -->
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Nutrición IA" />
    <style>
      @media (pointer: coarse) {
        input:not([type="file"]), textarea { min-width: 0; }
        input:focus, textarea:focus { font-size: 16px !important; }
      }
    </style>
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" href="/icon.png" />

    <!-- Service Worker Registration -->
    <script>
      if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
        window.addEventListener('load', function() {
          navigator.serviceWorker.register('/sw.js').then(function(reg) {
            console.log('PWA Service Worker registered:', reg.scope);
            try { reg.update(); } catch (_) {}
            reg.addEventListener('updatefound', function() {
              var newWorker = reg.installing;
              if (newWorker) {
                newWorker.addEventListener('statechange', function() {
                  if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    window.dispatchEvent(new CustomEvent('pwa-update-available'));
                  }
                });
              }
            });
          }).catch(function(err) {
            console.log('SW registration error:', err.message);
          });
        });
        navigator.serviceWorker.addEventListener('message', function(event) {
          if (event.data && event.data.type === 'SW_UPDATE_AVAILABLE') {
            window.dispatchEvent(new CustomEvent('pwa-update-available'));
          }
        });
      }
    </script>
`;

if (!html.includes('rel="manifest"')) {
  html = html.replace('</head>', `${pwaHeadTags}\n  </head>`);
  fs.writeFileSync(indexPath, html, 'utf-8');
  console.log('✅ PWA tags and Service Worker successfully injected into dist/index.html');
} else {
  console.log('ℹ️ PWA manifest tag already present in dist/index.html');
}
const assetPaths = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name !== 'sw.js' && !entry.name.endsWith('.map')) assetPaths.push('/' + path.relative(distPath, full).split(path.sep).join('/'));
  }
}
walk(distPath);
const version = crypto.createHash('sha256').update(fs.readFileSync(indexPath)).update(assetPaths.join('|')).digest('hex').slice(0,12);
const worker = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8')
  .replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assetPaths));
fs.writeFileSync(path.join(distPath, 'sw.js'), worker);
console.log('PWA: ' + assetPaths.length + ' recursos, versión ' + version);

// OCR is loaded only on demand. Keep its model out of the initial PWA download.
const reader = path.join(distPath, "ocr-v1");
fs.mkdirSync(reader, { recursive: true });
for (const file of [
  "tesseract.js/dist/tesseract.min.js",
  "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/tesseract.min.js.LICENSE.txt",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz",
]) {
  fs.copyFileSync(path.join(__dirname, "..", "node_modules", file), path.join(reader, path.basename(file)));
}
