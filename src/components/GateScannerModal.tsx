import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  QrCode,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { auth, googleProvider, signInWithPopup, signOut } from '../lib/firebase';
import {
  DigitalTicketDoc,
  formatAzeTimestamp,
  GateScanResult,
  resolveUserRole,
  subscribeAllTickets,
  verifyAndCheckInTicket,
} from '../lib/ticketingService';

interface GateScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GateScannerModal({ isOpen, onClose }: GateScannerModalProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [role, setRole] = useState<'admin' | 'gate' | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [manualInput, setManualInput] = useState('');
  const [scanningBusy, setScanningBusy] = useState(false);
  const [scanResult, setScanResult] = useState<GateScanResult | null>(null);
  const [tickets, setTickets] = useState<DigitalTicketDoc[]>([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastDecodedRef = useRef<{ payload: string; at: number }>({ payload: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u && u.emailVerified) {
        const resolved = await resolveUserRole(u.email);
        setRole(resolved);
      } else {
        setRole(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen || (role !== 'admin' && role !== 'gate')) return;
    const unsub = subscribeAllTickets(setTickets);
    return () => unsub();
  }, [isOpen, role]);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanResult(null);
    }
    return () => stopCamera();
  }, [isOpen, stopCamera]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleVerifyPayload = useCallback(
    async (raw: string) => {
      if (!raw.trim() || scanningBusy) return;
      setScanningBusy(true);
      try {
        const staffName = user?.displayName || user?.email?.split('@')[0] || 'Nəzarətçi';
        const res = await verifyAndCheckInTicket(raw, staffName);
        setScanResult(res);
      } catch (err) {
        setScanResult({
          verdict: 'invalid',
          title: 'YOXLAMA XƏTASI',
          message: err instanceof Error ? err.message : 'Bilet yoxlanılarkən xəta baş verdi.',
          ticket: null,
        });
      } finally {
        setScanningBusy(false);
      }
    },
    [scanningBusy, user]
  );

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Bu brauzerdə kamera dəstəyi yoxdur. Aşağıdan QR şəkil yükləyin və ya kodu əllə daxil edin.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError('Kameraya icazə verilmədi və ya kamera tapılmadı. QR şəkli yükləyin və ya kodu əllə yoxlayın.');
    }
  };

  useEffect(() => {
    if (!cameraActive) return;

    const scanFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded && decoded.data) {
            const now = Date.now();
            if (
              decoded.data !== lastDecodedRef.current.payload ||
              now - lastDecodedRef.current.at > 3000
            ) {
              lastDecodedRef.current = { payload: decoded.data, at: now };
              void handleVerifyPayload(decoded.data);
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [cameraActive, handleVerifyPayload]);

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded && decoded.data) {
          void handleVerifyPayload(decoded.data);
        } else {
          setScanResult({
            verdict: 'invalid',
            title: 'QR KOD OXUNMADI',
            message: 'Seçilən şəkildə etibarlı QR kod aşkar edilmədi.',
            ticket: null,
          });
        }
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Gate login error:', err);
    }
  };

  if (!isOpen) return null;

  const usedCount = tickets.filter((t) => t.status === 'used').length;
  const validCount = tickets.filter((t) => t.status === 'valid').length;
  const recentUsed = tickets.filter((t) => t.status === 'used').slice(0, 8);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nəzarət-Buraxılış Qapı Skaneri"
      className="fixed inset-0 z-50 bg-[#040608]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8"
    >
      <div className="max-w-5xl mx-auto bg-[#090E13] border border-[#15516E]/60 p-6 sm:p-9 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#D4A359]">
              UÇURUM · NƏZARƏT-BURAXILIŞ SİSTEMİ
            </p>
            <h2 className="mt-1 font-display text-3xl text-[#F2EFE9]">
              Qapı QR Bilet Yoxlanışı
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/15 hover:border-[#D4A359] text-xs text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Çıxış</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Bağla"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-white/15 text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {authLoading ? (
          <p className="text-sm text-[#9CA8B3] py-12 text-center">Yoxlanılır...</p>
        ) : !user ? (
          <div className="py-12 text-center space-y-5 max-w-md mx-auto">
            <QrCode className="w-10 h-10 text-[#D4A359] mx-auto" aria-hidden="true" />
            <h3 className="font-display text-2xl text-[#F2EFE9]">Nəzarətçi Girişi Tələb Olunur</h3>
            <p className="text-sm text-[#9CA8B3]">
              Qapıda QR kodlu biletləri skan etmək üçün səlahiyyətli Google hesabınızla daxil olun.
            </p>
            <button
              type="button"
              onClick={() => void handleLogin()}
              className="min-h-[46px] px-7 inline-flex items-center gap-2.5 bg-[#15516E] hover:bg-[#1C6A8F] text-[#F2EFE9] text-xs tracking-[0.2em] uppercase cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Google ilə Daxil Ol</span>
            </button>
          </div>
        ) : role !== 'admin' && role !== 'gate' ? (
          <div className="py-12 text-center space-y-4 max-w-md mx-auto">
            <ShieldAlert className="w-10 h-10 text-[#DC2626] mx-auto" aria-hidden="true" />
            <h3 className="font-display text-2xl text-[#F2EFE9]">İcazə Məhduddur</h3>
            <p className="text-sm text-[#9CA8B3]">
              «{user.email}» hesabı nəzarətçi və ya admin siyahısında deyil. Admin panelindən bu hesaba «Nəzarətçi» icazəsi verin.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Live Door Counters */}
            <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-5">
              <div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#9CA8B3]">
                  Cəmi Təsdiqli Bilet
                </p>
                <p className="mt-1 font-display text-3xl text-[#F2EFE9] tabular-nums">
                  {tickets.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#16A34A]">
                  Zala Daxil Olan
                </p>
                <p className="mt-1 font-display text-3xl text-[#F2EFE9] tabular-nums">
                  {usedCount}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#D4A359]">
                  Gözlənilən (İstifadəsiz)
                </p>
                <p className="mt-1 font-display text-3xl text-[#F2EFE9] tabular-nums">
                  {validCount}
                </p>
              </div>
            </div>

            {/* Scanner + Manual Check Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Camera + Manual Box */}
              <div className="lg:col-span-6 space-y-5">
                <div className="bg-[#050709] border border-white/12 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs tracking-[0.2em] uppercase text-[#D4A359]">
                      Kamera Skaneri
                    </p>
                    <div className="flex items-center gap-2">
                      {!cameraActive ? (
                        <button
                          type="button"
                          onClick={() => void startCamera()}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[#15516E] hover:bg-[#1C6A8F] text-xs tracking-[0.16em] uppercase text-[#F2EFE9] cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kameranı Aç</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/20 text-xs tracking-[0.16em] uppercase text-[#F2EFE9] cursor-pointer"
                        >
                          <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Dayandır</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[40px] px-3.5 inline-flex items-center gap-2 border border-white/15 hover:border-[#D4A359] text-xs text-[#9CA8B3] hover:text-[#F2EFE9] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Şəkildən Oxu</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadQrImage}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {cameraActive ? (
                    <div className="relative aspect-[4/3] bg-black overflow-hidden border border-[#15516E]">
                      <video
                        ref={videoRef}
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <canvas ref={canvasRef} className="hidden" />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-10 border-2 border-[#D4A359]/60"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[16/9] bg-[#070B0E] border border-dashed border-white/12 flex flex-col items-center justify-center p-6 text-center text-xs text-[#9CA8B3]">
                      <QrCode className="w-9 h-9 text-[#15516E] mb-3" aria-hidden="true" />
                      <p>Qapıda bileti yoxlamaq üçün kameranı açın və ya QR şəkli yükləyin.</p>
                      {cameraError && <p className="mt-2 text-[#E07A85]">{cameraError}</p>}
                    </div>
                  )}
                </div>

                {/* Manual Code Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleVerifyPayload(manualInput);
                  }}
                  className="bg-[#050709] border border-white/12 p-5 space-y-3"
                >
                  <label
                    htmlFor="gate-manual-code"
                    className="block text-xs tracking-[0.2em] uppercase text-[#9CA8B3]"
                  >
                    Bilet Kodu və ya QR Mətni ilə Yoxla
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="gate-manual-code"
                      type="text"
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Məs: TKT-... və ya UCR|TKT-...|QRT-..."
                      className="flex-1 min-h-[44px] px-3.5 bg-[#090E13] border border-white/15 focus:border-[#15516E] font-mono text-xs text-[#F2EFE9] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={scanningBusy || !manualInput.trim()}
                      className="min-h-[44px] px-5 bg-[#D4A359] hover:bg-[#E8C282] disabled:opacity-50 text-[#050709] text-xs tracking-[0.18em] uppercase font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{scanningBusy ? 'Yoxlanır...' : 'Yoxla'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Result Verdict Panel */}
              <div className="lg:col-span-6">
                {!scanResult ? (
                  <div className="bg-[#050709] border border-white/10 p-8 text-center space-y-3">
                    <p className="text-xs tracking-[0.22em] uppercase text-[#D4A359]">
                      YOXLAMA NƏTİCƏSİ
                    </p>
                    <p className="text-sm text-[#9CA8B3]">
                      QR kod oxunduqdan dərhal sonra biletin həqiqiliyi, qonağın yerləri və əvvəl istifadə edilib-edilmədiyi burada göstəriləcək.
                    </p>
                  </div>
                ) : scanResult.verdict === 'approved_entry' ? (
                  <div className="bg-[#081C11] border-2 border-[#16A34A] p-7 space-y-5">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-8 h-8 text-[#16A34A] shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-mono text-xs tracking-[0.16em] uppercase text-[#4ADE80]">
                          BURAXILIŞ İCAZƏSİ
                        </p>
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl text-[#F2EFE9]">
                          {scanResult.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#D1FAE5]/85">{scanResult.message}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9CA8B3]">
                          Qonaq
                        </p>
                        <p className="mt-1 text-sm font-medium text-[#F2EFE9]">
                          {scanResult.ticket.holderName}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9CA8B3]">
                          Yerlər
                        </p>
                        <p className="mt-1 font-mono text-sm text-[#E8C282]">
                          {scanResult.ticket.seats.join(', ')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9CA8B3]">
                          Seans
                        </p>
                        <p className="mt-1 text-[#F2EFE9]">{scanResult.ticket.showtimeLabel}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9CA8B3]">
                          Qeydə Alınan Saat
                        </p>
                        <p className="mt-1 font-mono text-[#4ADE80] tabular-nums">
                          {scanResult.checkedInTimeLabel}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : scanResult.verdict === 'already_used' ? (
                  <div className="bg-[#230B0E] border-2 border-[#DC2626] p-7 space-y-5">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="w-8 h-8 text-[#DC2626] shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-mono text-xs tracking-[0.16em] uppercase text-[#FCA5A5]">
                          TƏKRAR İSTİFADƏ BLOKLANDI
                        </p>
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl text-[#F2EFE9]">
                          {scanResult.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#FECACA]">{scanResult.message}</p>
                      </div>
                    </div>

                    <div className="bg-[#050709]/80 border border-[#DC2626]/50 p-4 flex items-center gap-3">
                      <Clock className="w-5 h-5 text-[#FCA5A5] shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-[10px] tracking-[0.2em] uppercase text-[#FCA5A5]">
                          Sonuncu Dəfə İstifadə Olunduğu Tarix və Saat
                        </p>
                        <p className="mt-1 font-mono text-base font-semibold text-[#F2EFE9] tabular-nums">
                          {scanResult.lastUsedTimeLabel}
                        </p>
                        {scanResult.ticket.checkedInBy && (
                          <p className="mt-0.5 text-[11px] text-[#9CA8B3]">
                            Yoxlayan: {scanResult.ticket.checkedInBy}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9CA8B3]">
                          Bilet Sahibi
                        </p>
                        <p className="mt-1 text-[#F2EFE9]">{scanResult.ticket.holderName}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#9CA8B3]">
                          Yerlər
                        </p>
                        <p className="mt-1 font-mono text-[#E8C282]">
                          {scanResult.ticket.seats.join(', ')}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#230B0E] border-2 border-[#DC2626] p-7 space-y-4">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="w-8 h-8 text-[#DC2626] shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-mono text-xs tracking-[0.16em] uppercase text-[#FCA5A5]">
                          GİRİŞ QADAĞANDIR
                        </p>
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl text-[#F2EFE9]">
                          {scanResult.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#FECACA]">{scanResult.message}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Door Scans */}
            <div className="pt-6 border-t border-white/10 space-y-4">
              <p className="text-xs tracking-[0.22em] uppercase text-[#D4A359]">
                Son Qapı Girişləri Tarixçəsi
              </p>
              {recentUsed.length === 0 ? (
                <p className="text-xs text-[#9CA8B3]">Hələ qapıdan giriş qeydə alınmayıb.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] tracking-[0.18em] uppercase text-[#9CA8B3]">
                        <th className="py-2.5 pr-4">Bilet Kodu</th>
                        <th className="py-2.5 pr-4">Qonaq</th>
                        <th className="py-2.5 pr-4">Yerlər</th>
                        <th className="py-2.5 pr-4">İstifadə Saatı</th>
                        <th className="py-2.5">Nəzarətçi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentUsed.map((t) => (
                        <tr key={t.ticketId} className="border-b border-white/6 text-[#F2EFE9]">
                          <td className="py-2.5 pr-4 font-mono text-[#E8C282] tabular-nums">
                            {t.ticketId}
                          </td>
                          <td className="py-2.5 pr-4">{t.holderName}</td>
                          <td className="py-2.5 pr-4 font-mono">{t.seats.join(', ')}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-[#4ADE80]">
                            {formatAzeTimestamp(t.checkedInAt)}
                          </td>
                          <td className="py-2.5 text-[#9CA8B3]">{t.checkedInBy || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
