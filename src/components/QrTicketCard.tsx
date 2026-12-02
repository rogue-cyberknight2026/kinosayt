import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Calendar, Check, Copy, Download, MapPin, ShieldAlert, Sparkles, Ticket } from 'lucide-react';
import {
  buildQrPayload,
  DigitalTicketDoc,
  formatAzeTimestamp,
  getTicketPublicUrl,
} from '../lib/ticketingService';
import { filmConfig } from '../config/filmConfig';

interface QrTicketCardProps {
  ticket: DigitalTicketDoc;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function loadImageSafe(src: string, timeoutMs = 3500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetY = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

async function generatePosterTicketPng(
  ticket: DigitalTicketDoc,
  qrDataUrl: string,
): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const [posterImg, qrImg] = await Promise.all([
    loadImageSafe(filmConfig.media.heroImage),
    loadImageSafe(qrDataUrl, 5000),
  ]);

  if (!qrImg) return qrDataUrl;

  const W = 900;
  const H = 1540;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qrDataUrl;

  // Outer obsidian stage
  ctx.fillStyle = '#050304';
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient crimson radial glow
  const ambient = ctx.createRadialGradient(W / 2, 180, 40, W / 2, 340, 620);
  ambient.addColorStop(0, 'rgba(158, 27, 43, 0.28)');
  ambient.addColorStop(1, 'rgba(5, 3, 4, 0)');
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, W, H);

  // Main Poster Card Container
  const cardX = 36;
  const cardY = 36;
  const cardW = W - 72;
  const cardH = H - 72;

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.clip();

  ctx.fillStyle = '#090507';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // 1. Poster Artwork Section (top 540px inside card)
  const heroH = 540;
  if (posterImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX, cardY, cardW, heroH);
    ctx.clip();
    drawImageCover(ctx, posterImg, cardX, cardY, cardW, heroH);
    ctx.restore();
  } else {
    const fallbackHero = ctx.createLinearGradient(cardX, cardY, cardX, cardY + heroH);
    fallbackHero.addColorStop(0, '#2B090F');
    fallbackHero.addColorStop(1, '#090507');
    ctx.fillStyle = fallbackHero;
    ctx.fillRect(cardX, cardY, cardW, heroH);
  }

  // Dark atmospheric vignette over poster image
  const heroGrad = ctx.createLinearGradient(0, cardY, 0, cardY + heroH);
  heroGrad.addColorStop(0, 'rgba(6, 4, 5, 0.55)');
  heroGrad.addColorStop(0.45, 'rgba(6, 4, 5, 0.35)');
  heroGrad.addColorStop(0.82, 'rgba(9, 5, 7, 0.88)');
  heroGrad.addColorStop(1, 'rgba(9, 5, 7, 1)');
  ctx.fillStyle = heroGrad;
  ctx.fillRect(cardX, cardY, cardW, heroH);

  // Top badges row
  const badgeY = cardY + 34;
  drawRoundedRectPath(ctx, cardX + 36, badgeY, 248, 36, 18);
  ctx.fillStyle = 'rgba(158, 27, 43, 0.88)';
  ctx.fill();
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F3ECEA';
  ctx.textBaseline = 'middle';
  ctx.fillText('RƏSMİ KİNO BİLETİ', cardX + 60, badgeY + 18);

  const isCancelled = ticket.status === 'cancelled';
  const isUsed = ticket.status === 'used';
  const statusText = isCancelled ? 'LƏĞV EDİLİB' : isUsed ? 'İSTİFADƏ OLUNUB' : 'ETİBARLI BİLET';
  const statusBg = isCancelled
    ? 'rgba(220, 38, 38, 0.25)'
    : isUsed
      ? 'rgba(217, 119, 6, 0.25)'
      : 'rgba(22, 163, 74, 0.24)';
  const statusBorder = isCancelled ? '#EF4444' : isUsed ? '#F59E0B' : '#22C55E';
  const statusTextColor = isCancelled ? '#FCA5A5' : isUsed ? '#FDE68A' : '#4ADE80';

  const statusPillW = 210;
  const statusPillX = cardX + cardW - 36 - statusPillW;
  drawRoundedRectPath(ctx, statusPillX, badgeY, statusPillW, 36, 18);
  ctx.fillStyle = statusBg;
  ctx.fill();
  ctx.strokeStyle = statusBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = statusTextColor;
  ctx.textAlign = 'center';
  ctx.fillText(statusText, statusPillX + statusPillW / 2, badgeY + 18);
  ctx.textAlign = 'left';

  // Poster Title Block
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#E0485A';
  ctx.fillText('KƏNAN VƏLİYEVİN PSİXOLOJİ DRAM FİLMİ', cardX + 38, cardY + 370);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 24;
  ctx.font = '600 96px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#F3ECEA';
  ctx.fillText(filmConfig.meta.title, cardX + 36, cardY + 448);
  ctx.restore();

  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#D6CCCE';
  ctx.fillText(
    `${filmConfig.premiere.venue}  ·  ${filmConfig.premiere.date}`,
    cardX + 38,
    cardY + 506,
  );

  // Subtle crimson separator under hero
  const sepGrad = ctx.createLinearGradient(cardX + 36, 0, cardX + cardW - 36, 0);
  sepGrad.addColorStop(0, 'rgba(224, 72, 90, 0.65)');
  sepGrad.addColorStop(0.5, 'rgba(224, 72, 90, 0.25)');
  sepGrad.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
  ctx.fillStyle = sepGrad;
  ctx.fillRect(cardX + 36, cardY + heroH + 6, cardW - 72, 1.5);

  // 2. Ticket Details Section
  const leftColX = cardX + 42;
  const rightColX = cardX + cardW / 2 + 24;
  const colMaxW = cardW / 2 - 70;

  const drawField = (
    x: number,
    y: number,
    label: string,
    value: string,
    valueFont: string,
    valueColor: string,
  ) => {
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#A89C9E';
    ctx.fillText(label, x, y);
    ctx.font = valueFont;
    ctx.fillStyle = valueColor;
    ctx.fillText(fitText(ctx, value, colMaxW), x, y + 34);
  };

  drawField(
    leftColX,
    cardY + 592,
    'QONAQ',
    ticket.holderName,
    '600 26px "Plus Jakarta Sans", sans-serif',
    '#F3ECEA',
  );
  drawField(
    rightColX,
    cardY + 592,
    'ÖDƏNİŞ KODU',
    ticket.orderCode,
    '600 25px "JetBrains Mono", monospace',
    '#F06A78',
  );

  drawField(
    leftColX,
    cardY + 696,
    'SEANS',
    ticket.showtimeLabel,
    '500 22px "Plus Jakarta Sans", sans-serif',
    '#F3ECEA',
  );
  drawField(
    rightColX,
    cardY + 696,
    'KATEQORİYA',
    ticket.tierName,
    '500 22px "Plus Jakarta Sans", sans-serif',
    '#E5DADC',
  );

  drawField(
    leftColX,
    cardY + 800,
    'SEÇİLMİŞ YERLƏR',
    ticket.seats.join(', '),
    '700 28px "JetBrains Mono", monospace',
    '#F06A78',
  );
  drawField(
    rightColX,
    cardY + 800,
    'MƏBLƏĞ',
    `${ticket.totalAmount} AZN`,
    '700 28px "JetBrains Mono", monospace',
    '#F3ECEA',
  );

  // 3. Cinema Perforated Tear-Line
  const tearY = cardY + 908;
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 72, 90, 0.42)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX + 34, tearY);
  ctx.lineTo(cardX + cardW - 34, tearY);
  ctx.stroke();
  ctx.restore();

  // Left & Right ticket punch holes
  ctx.fillStyle = '#050304';
  ctx.beginPath();
  ctx.arc(cardX, tearY, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, tearY, 24, 0, Math.PI * 2);
  ctx.fill();

  // 4. Scannable QR Entry Stub
  const qrBoxSize = 356;
  const qrBoxX = W / 2 - qrBoxSize / 2;
  const qrBoxY = tearY + 48;

  drawRoundedRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 22);
  ctx.fillStyle = '#F3ECEA';
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 72, 90, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const qrPad = 24;
  ctx.drawImage(qrImg, qrBoxX + qrPad, qrBoxY + qrPad, qrBoxSize - qrPad * 2, qrBoxSize - qrPad * 2);

  // Ticket ID & Footer Prompt
  ctx.textAlign = 'center';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F06A78';
  ctx.fillText(ticket.ticketId, W / 2, qrBoxY + qrBoxSize + 44);

  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#A89C9E';
  ctx.fillText(
    'ZALA DAXİL OLARKƏN QR KODU NƏZARƏTÇİYƏ TƏQDİM EDİN',
    W / 2,
    qrBoxY + qrBoxSize + 80,
  );

  ctx.font = 'italic 400 21px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#8F8285';
  ctx.fillText(
    '«Bəzən insan özünü günahkar hesab edərək özünü uçuruma aparır.»',
    W / 2,
    cardY + cardH - 36,
  );
  ctx.textAlign = 'left';

  ctx.restore();

  // Outer card crimson rim
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.strokeStyle = 'rgba(158, 27, 43, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  return canvas.toDataURL('image/png', 1.0);
}

export function QrTicketCard({ ticket }: QrTicketCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  const qrPayload = buildQrPayload(ticket.ticketId, ticket.qrToken);
  const publicUrl = getTicketPublicUrl(ticket.ticketId);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 520,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#060405',
        light: '#F3ECEA',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation error:', err);
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPosterTicket = async () => {
    if (!qrDataUrl || downloadingPoster) return;
    setDownloadingPoster(true);
    try {
      const posterPngUrl = await generatePosterTicketPng(ticket, qrDataUrl);
      const link = document.createElement('a');
      link.href = posterPngUrl;
      link.download = `UCURUM-Poster-Bilet-${ticket.ticketId}.png`;
      link.click();
    } finally {
      setDownloadingPoster(false);
    }
  };

  const isUsed = ticket.status === 'used';
  const isCancelled = ticket.status === 'cancelled';

  return (
    <div className="relative rounded-2xl bg-[#070405] border border-[#9E1B2B]/80 shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden">
      {/* Top Film Poster Artwork Header */}
      <div className="relative min-h-[210px] sm:min-h-[240px] flex flex-col justify-between p-5 sm:p-7 overflow-hidden">
        <img
          src={filmConfig.media.heroImage}
          alt={filmConfig.media.heroImageAlt}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-105"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#060405]/70 via-[#070405]/60 to-[#070405]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(158,27,43,0.35),transparent_55%)]"
        />

        {/* Top Badges */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#9E1B2B]/85 border border-[#E0485A]/50 font-mono text-[10px] tracking-[0.2em] uppercase text-[#F3ECEA]">
            <Sparkles className="w-3 h-3 text-[#F06A78]" aria-hidden="true" />
            RƏSMİ KİNO BİLETİ
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono text-[10px] tracking-[0.16em] uppercase font-medium ${
              isCancelled
                ? 'bg-[#DC2626]/20 border-[#DC2626]/55 text-[#FCA5A5]'
                : isUsed
                  ? 'bg-[#D97706]/20 border-[#D97706]/55 text-[#FDE68A]'
                  : 'bg-[#16A34A]/20 border-[#16A34A]/55 text-[#4ADE80]'
            }`}
          >
            {isCancelled || isUsed ? (
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isCancelled ? 'Ləğv edilib' : isUsed ? 'İstifadə olunub' : 'Etibarlı Bilet'}
          </span>
        </div>

        {/* Film Title & Cinema Venue */}
        <div className="relative z-10 pt-8 space-y-1.5">
          <p className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#E0485A]">
            KƏNAN VƏLİYEVİN PSİXOLOJİ DRAM FİLMİ
          </p>
          <h3 className="font-display text-4xl sm:text-5xl tracking-[0.14em] text-[#F3ECEA] drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)]">
            {filmConfig.meta.title}
          </h3>
          <p className="inline-flex items-center gap-1.5 text-xs text-[#D6CCCE]">
            <MapPin className="w-3.5 h-3.5 text-[#E0485A] shrink-0" aria-hidden="true" />
            <span>
              {filmConfig.premiere.venue} · {filmConfig.premiere.date}
            </span>
          </p>
        </div>
      </div>

      {/* Purchased Details & QR Entry Stub */}
      <div className="relative px-5 sm:px-7 pb-6 pt-2">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center pb-6">
          <div className="sm:col-span-7 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                Qonaq
              </p>
              <p className="mt-1 text-sm sm:text-base text-[#F3ECEA] font-semibold">
                {ticket.holderName}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                Ödəniş Kodu
              </p>
              <p className="mt-1 font-mono text-sm text-[#F06A78] tabular-nums">
                {ticket.orderCode}
              </p>
            </div>
            <div className="col-span-2">
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                Seans
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#F3ECEA]">
                <Calendar className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                <span>{ticket.showtimeLabel}</span>
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                Kateqoriya
              </p>
              <p className="mt-1 text-xs sm:text-sm text-[#E5DADC]">{ticket.tierName}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                Məbləğ
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#F3ECEA] tabular-nums">
                {ticket.totalAmount} AZN
              </p>
            </div>
            <div className="col-span-2">
              <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5">
                Seçilmiş Yerlər
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ticket.seats.map((seat) => (
                  <span
                    key={seat}
                    className="px-2.5 py-1 rounded-lg bg-[#1A0A0E] border border-[#E0485A]/50 font-mono text-xs font-semibold text-[#F06A78] tabular-nums"
                  >
                    {seat}
                  </span>
                ))}
              </div>
            </div>

            {isUsed && ticket.checkedInAt && (
              <div className="col-span-2 rounded-xl bg-[#D97706]/10 border border-[#D97706]/35 p-3">
                <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#FBBF24]">
                  Qapıda Qeydə Alınan Giriş Saatı
                </p>
                <p className="mt-1 font-mono text-xs text-[#F3ECEA] tabular-nums">
                  {formatAzeTimestamp(ticket.checkedInAt)}
                  {ticket.checkedInBy ? ` · ${ticket.checkedInBy}` : ''}
                </p>
              </div>
            )}
          </div>

          {/* Perforated Mobile Divider */}
          <div className="sm:hidden border-t border-dashed border-[#E0485A]/35" />

          {/* QR Entry Stub */}
          <div className="sm:col-span-5 flex flex-col items-center justify-center sm:border-l sm:border-dashed sm:border-[#E0485A]/35 sm:pl-6">
            <div className="p-3 rounded-xl bg-[#F3ECEA] border-2 border-[#E0485A]/75 shadow-[0_12px_32px_rgba(0,0,0,0.6)]">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`${ticket.ticketId} QR kodu`}
                  className="w-40 h-40 block"
                />
              ) : (
                <div className="w-40 h-40 flex items-center justify-center text-xs text-[#060405]">
                  QR hazırlanır...
                </div>
              )}
            </div>
            <p className="mt-2.5 font-mono text-xs text-[#F06A78] tabular-nums">
              {ticket.ticketId}
            </p>
            <p className="mt-1 font-mono text-[9px] tracking-[0.18em] uppercase text-[#A89C9E] text-center">
              Qapıda skan etmək üçün təqdim edin
            </p>
          </div>
        </div>

        {/* Perforation Tear Line & Notches */}
        <div className="relative py-1">
          <span
            aria-hidden="true"
            className="absolute -left-8 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#060405] border-r border-[#9E1B2B]/80"
          />
          <span
            aria-hidden="true"
            className="absolute -right-8 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#060405] border-l border-[#9E1B2B]/80"
          />
          <div className="border-t border-dashed border-white/15" />
        </div>

        {/* Footer Actions */}
        <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#120A0D] border border-white/15 hover:border-[#E0485A] text-[11px] font-mono tracking-[0.16em] uppercase text-[#F3ECEA] hover:text-[#F06A78] transition-colors cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                <span>Link Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bilet Linkini Kopyala</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadPosterTicket()}
            disabled={!qrDataUrl || downloadingPoster}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-[#F3ECEA] font-mono text-[11px] tracking-[0.16em] uppercase shadow-[0_8px_22px_rgba(158,27,43,0.4)] transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{downloadingPoster ? 'Poster Hazırlanır...' : 'Poster Bileti Yüklə'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
