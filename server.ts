/// <reference types="node" />
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { ChatApiError, createFilmChatStream, mapChatError, StreamChunk } from './server/filmChat.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_SEO_ORIGIN = 'https://ais-pre-lg5cuevdxvpqwex22zbltn-756082628233.europe-west1.run.app';

function resolveRequestOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
    ?.split(',')[0]
    ?.trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host = req.get('host');
  return host ? `${proto}://${host}` : DEFAULT_SEO_ORIGIN;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectRouteSeoIntoHtml(html: string, req: express.Request): string {
  const origin = resolveRequestOrigin(req);
  const reqPath = req.path.replace(/\/+$/, '').toLowerCase() || '/';

  let title = 'UÇURUM — Rəsmi Film Saytı | Kənan Vəliyev (2027)';
  let description =
    'Kənan Vəliyevin «UÇURUM» psixoloji dram filmi (2027). Süjet, treyler, aktyor heyəti və Şirvan Şəhər Kinoteatrına onlayn bilet al.';
  let robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  let canonicalPath = '/';

  if (reqPath === '/bilet') {
    const isLookup = req.query.tab === 'yoxla' || req.query.tab === 'lookup';
    title = isLookup
      ? 'Bilet Yoxla — UÇURUM (2027) | Şirvan Şəhər Kinoteatrı'
      : 'Bilet Al — UÇURUM (2027) | Şirvan Şəhər Kinoteatrı';
    description = isLookup
      ? 'UCR və ya TKT bilet kodunuzla «UÇURUM» filmi üçün sifariş statusunu yoxlayın və poster QR biletinizi yükləyin.'
      : 'Şirvan Şəhər Kinoteatrında «UÇURUM» psixoloji dram filminin premyera seansları üçün zalda yer seçin və QR biletinizi alın.';
    robots = 'index, follow, max-image-preview:large, max-snippet:-1';
    canonicalPath = '/bilet';
  } else if (reqPath === '/admin') {
    title = 'Admin Panel — UÇURUM';
    description = 'UÇURUM bilet sifarişlərinin idarəetmə paneli.';
    robots = 'noindex, nofollow, noarchive';
    canonicalPath = '/admin';
  } else if (reqPath === '/nezaret' || reqPath === '/gate') {
    title = 'Nəzarətçi Portalı — UÇURUM';
    description = 'UÇURUM zal girişi QR bilet yoxlama portalı.';
    robots = 'noindex, nofollow, noarchive';
    canonicalPath = '/nezaret';
  }

  const canonicalUrl = `${origin}${canonicalPath}`;

  let result = html.split(DEFAULT_SEO_ORIGIN).join(origin);
  result = result.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`);
  result = result.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/i,
    `<meta name="description" content="${escapeHtmlAttr(description)}" />`,
  );
  result = result.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/>/i,
    `<meta name="robots" content="${escapeHtmlAttr(robots)}" />`,
  );
  result = result.replace(
    /<meta\s+name="googlebot"\s+content="[^"]*"\s*\/>/i,
    `<meta name="googlebot" content="${escapeHtmlAttr(robots)}" />`,
  );
  result = result.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/i,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
  );
  result = result.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
  );
  result = result.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
  );
  result = result.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`,
  );
  result = result.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`,
  );
  result = result.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
  );
  return result;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '1mb' }));

  // Prevent search engines from indexing admin, gatekeeper, or API endpoints
  app.use((req, res, next) => {
    const reqPath = req.path.replace(/\/+$/, '').toLowerCase();
    if (
      reqPath === '/admin' ||
      reqPath === '/nezaret' ||
      reqPath === '/gate' ||
      reqPath.startsWith('/api/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    next();
  });

  app.get('/robots.txt', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.type('text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /bilet',
        'Allow: /src/assets/images/',
        'Disallow: /admin',
        'Disallow: /nezaret',
        'Disallow: /gate',
        'Disallow: /api/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.type('application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
  <url>
    <loc>${origin}/</loc>
    <lastmod>2026-12-06</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
    <image:image>
      <image:loc>${origin}/src/assets/images/ucurum_hero_night_road_1796138996601.jpg</image:loc>
      <image:title>UÇURUM — Rəsmi Film Saytı</image:title>
      <image:caption>Kənan Vəliyevin «UÇURUM» psixoloji dram filmi — gecə yolunda Cavid</image:caption>
    </image:image>
    <image:image>
      <image:loc>${origin}/src/assets/images/ucurum_trailer_crash_frame_1796138997210.jpg</image:loc>
      <image:title>UÇURUM — Rəsmi Tizer Kadrı</image:title>
      <image:caption>Yağışlı gecə döngəsində qırmızı əyləc işıqları</image:caption>
    </image:image>
    <image:image>
      <image:loc>${origin}/src/assets/images/ucurum_empty_building_still_1796138997666.jpg</image:loc>
      <image:title>UÇURUM — Boş Tikili Səhnəsi</image:title>
      <image:caption>Səhnə 20 · Səndən Sonra</image:caption>
    </image:image>
  </url>
  <url>
    <loc>${origin}/bilet</loc>
    <lastmod>2026-12-06</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
    <image:image>
      <image:loc>${origin}/src/assets/images/ucurum_hero_night_road_1796138996601.jpg</image:loc>
      <image:title>UÇURUM — Onlayn Bilet Rezervasiyası</image:title>
      <image:caption>Şirvan Şəhər Kinoteatrında premyera biletləri</image:caption>
    </image:image>
  </url>
</urlset>`);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req, res) => {
    let headersSentAsStream = false;

    try {
      const stream = await createFilmChatStream(req.body?.messages);

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      headersSentAsStream = true;

      let fullText = '';
      for await (const rawChunk of stream) {
        const chunk = rawChunk as StreamChunk;
        const delta = chunk.text;
        if (delta) {
          fullText += delta;
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      }

      if (!fullText.trim()) {
        res.write(
          `data: ${JSON.stringify({ error: 'Modeldən boş cavab qayıtdı. Zəhmət olmasa yenidən cəhd edin.' })}\n\n`,
        );
      } else {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    } catch (err) {
      const mapped = mapChatError(err);
      if (headersSentAsStream) {
        res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
        res.end();
      } else {
        const status = err instanceof ChatApiError ? err.statusCode : mapped.statusCode;
        res.status(status).json({ error: mapped.message });
      }
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');

    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        const template = fs.readFileSync(indexHtml, 'utf-8');
        res.type('text/html; charset=utf-8').send(injectRouteSeoIntoHtml(template, req));
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`UÇURUM server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
