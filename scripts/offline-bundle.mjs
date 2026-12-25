// Builds FrameForge into one HTML file that opens with a double-click and needs no internet.
// Usage: npm run build:offline [-- <output.html>]   (default: offline/FrameForge.html)
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const out = process.argv[2] ?? 'offline/FrameForge.html';
const live = 'https://wrucebayne29.github.io/frameforge/';

// Share links cannot work from file://, so they point at the live site. The build stops below if
// the source has changed and one of these replacements no longer applies.
const seen = new Set();
const offline = {
  name: 'offline-file',
  enforce: 'pre',
  transform(code, id) {
    if (!/\/src\/.*\.tsx?$/.test(id.split('?')[0])) return null;
    let next = code;
    const swap = (from, to, tag) => {
      if (next.includes(from)) {
        next = next.split(from).join(to);
        seen.add(tag);
      }
    };
    swap('(project, window.location.href)', `(project, ${JSON.stringify(live)})`, 'share');
    if (/shareUrl/.test(code)) {
      swap("window.history.replaceState(null, '', url);", '', 'history');
      swap(
        'await navigator.clipboard.writeText(url);',
        "await navigator.clipboard.writeText(url).catch(() => { window.prompt('Copy this link', url); });",
        'clipboard',
      );
    }
    return next === code ? null : { code: next, map: null };
  },
};
await build({
  configFile: false,
  logLevel: 'warn',
  base: './',
  plugins: [offline, react()],
  build: {
    outDir: 'dist-offline',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 100_000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
for (const tag of ['share', 'history', 'clipboard']) {
  if (!seen.has(tag)) throw new Error('replacement not applied: ' + tag);
}

const dir = 'dist-offline/assets';
const files = readdirSync(dir);
const js = files.filter((f) => f.endsWith('.js'));
const css = files.filter((f) => f.endsWith('.css'));
if (js.length !== 1) throw new Error('expected one script, got ' + js.join(', '));
const other = files.filter((f) => !/\.(js|css)$/.test(f));
if (other.length) throw new Error('assets left outside the file: ' + other.join(', '));
let html = readFileSync('dist-offline/index.html', 'utf8');
html = html.replace(/<script type="module"[^>]*src="[^"]*"[^>]*><\/script>/, '');
html = html.replace(/<link rel="(stylesheet|modulepreload)"[^>]*>/g, '');
const icon = Buffer.from(readFileSync('public/favicon.svg')).toString('base64');
html = html.replace('./favicon.svg', () => 'data:image/svg+xml;base64,' + icon);
const style = css
  .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style');
const code = readFileSync(`${dir}/${js[0]}`, 'utf8')
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '\\x3C!--');
html = html.replace('</head>', () => `<style>${style}</style>\n</head>`);
html = html.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1e6).toFixed(1)} MB)`);
