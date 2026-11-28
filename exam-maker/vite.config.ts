import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

/** 보안 정책: 외부 요청 0개, 인라인 스크립트 금지 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

/** 서비스 워커는 같은 출처 파일을 미리 받아야 하므로 connect-src 'self'만 허용(외부는 여전히 불가) */
export const SW_CSP = "default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'";

/** 미리보기 서버: 페이지에는 CSP, 서비스 워커에는 SW_CSP 헤더 */
function previewHeaders(): Plugin {
  return {
    name: 'preview-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const sw = (req.url ?? '').split('?')[0].endsWith('/sw.js');
        res.setHeader('Content-Security-Policy', sw ? SW_CSP : CSP);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
        if (!sw) res.setHeader('X-Frame-Options', 'DENY');
        next();
      });
    },
  };
}

function csp(): Plugin {
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
    },
  };
}

/** 빌드 결과 전체를 미리 받아 두는 서비스 워커 생성(외부 라이브러리 없이) */
function serviceWorker(): Plugin {
  return {
    name: 'sw',
    apply: 'build',
    generateBundle(_o, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.woff') && f !== 'sw.js');
      const list = ['./', ...files.map((f) => `./${f}`), './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];
      const version = createHash('sha256').update(list.join('|')).digest('hex').slice(0, 12);
      const src = readFileSync('sw/sw.js', 'utf8').replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(list));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), csp(), serviceWorker(), previewHeaders()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  server: { port: 5173 },
  preview: { port: 4173 },
});
