import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ShieldAlert, Ticket } from 'lucide-react';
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

export function QrTicketCard({ ticket }: QrTicketCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const qrPayload = buildQrPayload(ticket.ticketId, ticket.qrToken);
  const publicUrl = getTicketPublicUrl(ticket.ticketId);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#050709',
        light: '#F2EFE9',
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

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `UCURUM-Bilet-${ticket.ticketId}.png`;
    link.click();
  };

  const isUsed = ticket.status === 'used';
  const isCancelled = ticket.status === 'cancelled';

  return (
    <div className="relative bg-[#050709] border border-[#15516E] p-6 sm:p-8 overflow-hidden">
      {/* Cinema Ticket Perforation Notches */}
      <span
        aria-hidden="true"
        className="absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#090E13] border-r border-[#15516E]"
      />
      <span
        aria-hidden="true"
        className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#090E13] border-l border-[#15516E]"
      />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-white/15 pb-5">
        <div>
          <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#D4A359]">
            RƏSMİ KİNO BİLETİ · QR GİRİŞ
          </p>
          <h3 className="mt-1 font-display text-3xl sm:text-4xl tracking-[0.14em] text-[#F2EFE9]">
            {filmConfig.meta.title}
          </h3>
          <p className="mt-1 text-xs text-[#9CA8B3]">{filmConfig.premiere.venue}</p>
        </div>

        <div className="text-right">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.18em] uppercase font-medium ${
              isCancelled
                ? 'text-[#DC2626]'
                : isUsed
                  ? 'text-[#D97706]'
                  : 'text-[#16A34A]'
            }`}
          >
            {isCancelled || isUsed ? (
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isCancelled
              ? 'Ləğv edilib'
              : isUsed
                ? 'İstifadə olunub'
                : 'Etibarlı Bilet'}
          </span>
          <p className="mt-1 font-mono text-xs text-[#E8C282] tabular-nums">{ticket.ticketId}</p>
        </div>
      </div>

      {/* Main Content: Details + QR */}
      <div className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
        <div className="sm:col-span-7 grid grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3]">Qonaq</p>
            <p className="mt-1 text-sm text-[#F2EFE9] font-medium">{ticket.holderName}</p>
          </div>
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3]">Ödəniş Kodu</p>
            <p className="mt-1 font-mono text-sm text-[#E8C282] tabular-nums">
              {ticket.orderCode}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3]">Seans</p>
            <p className="mt-1 text-sm text-[#F2EFE9]">{ticket.showtimeLabel}</p>
          </div>
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3]">
              Seçilmiş Yerlər
            </p>
            <p className="mt-1 font-mono text-sm text-[#E8C282] tabular-nums">
              {ticket.seats.join(', ')}
            </p>
          </div>
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#9CA8B3]">Məbləğ</p>
            <p className="mt-1 font-mono text-sm text-[#F2EFE9] tabular-nums">
              {ticket.totalAmount} AZN
            </p>
          </div>

          {isUsed && ticket.checkedInAt && (
            <div className="col-span-2 pt-3 border-t border-white/10">
              <p className="text-[10px] tracking-[0.2em] uppercase text-[#D97706]">
                Sonuncu Giriş Saatı
              </p>
              <p className="mt-1 font-mono text-xs text-[#F2EFE9] tabular-nums">
                {formatAzeTimestamp(ticket.checkedInAt)}
              </p>
            </div>
          )}
        </div>

        <div className="sm:col-span-5 flex flex-col items-center">
          <div className="p-3 bg-[#F2EFE9] border border-[#D4A359]/60">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`${ticket.ticketId} QR kodu`}
                className="w-40 h-40 block"
              />
            ) : (
              <div className="w-40 h-40 flex items-center justify-center text-xs text-[#050709]">
                QR hazırlanır...
              </div>
            )}
          </div>
          <p className="mt-2 font-mono text-[9px] tracking-[0.18em] text-[#9CA8B3] text-center">
            Qapıda skan etmək üçün təqdim edin
          </p>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleCopyUrl}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 border border-white/15 hover:border-[#D4A359] text-[11px] tracking-[0.18em] uppercase text-[#F2EFE9] hover:text-[#E8C282] transition-colors cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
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
          onClick={handleDownloadQr}
          disabled={!qrDataUrl}
          className="inline-flex items-center gap-2 min-h-[40px] px-5 bg-[#15516E] hover:bg-[#1C6A8F] disabled:opacity-50 text-[#F2EFE9] text-[11px] tracking-[0.18em] uppercase transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>QR Kodu Yüklə</span>
        </button>
      </div>
    </div>
  );
}
