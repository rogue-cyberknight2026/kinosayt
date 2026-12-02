import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  QrCode,
  Search,
  ShieldAlert,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  auth,
  getAuthErrorMessage,
  signInWithCodeAndPassword,
  signOut,
} from '../lib/firebase';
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
  standalone?: boolean;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function GateScannerModal({
  isOpen,
  onClose,
  standalone = true,
}: GateScannerModalProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [role, setRole] = useState<'admin' | 'gate' | null>(null);
  const [staffDisplayName, setStaffDisplayName] = useState('');
  const [authLoading, setAuthLoading] = useState(true);

  const [loginCode, setLoginCode] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [manualInput, setManualInput] = useState('');
  const [scanningBusy, setScanningBusy] = useState(false);
  const [scanResult, setScanResult] = useState<GateScanResult | null>(null);
  const [tickets, setTickets] = useState<DigitalTicketDoc[]>([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isEmbeddedIframe, setIsEmbeddedIframe] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const verifyingRef = useRef(false);
  const staffNameRef = useRef('Nəzarətçi');
  const soundEnabledRef = useRef(true);
  const lastDecodedRef = useRef<{ payload: string; at: number }>({ payload: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    staffNameRef.current = staffDisplayName || 'Nəzarətçi';
  }, [staffDisplayName]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    try {
      setIsEmbeddedIframe(window.self !== window.top);
    } catch {
      setIsEmbeddedIframe(true);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const resolved = await resolveUserRole(u);
        setRole(resolved.role);
        setStaffDisplayName(resolved.displayName || resolved.accessCode || 'Nəzarətçi');
      } else {
        setRole(null);
        setStaffDisplayName('');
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
    if (videoRef.current) {
      videoRef.current.srcObject = null;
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

  const playVerdictFeedback = useCallback((verdict: GateScanResult['verdict']) => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(verdict === 'approved_entry' ? 70 : [110, 60, 120]);
      }
    } catch {
      // ignore vibration unavailability
    }
    if (!soundEnabledRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = verdict === 'approved_entry' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(verdict === 'approved_entry' ? 880 : 240, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.19);
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 260);
    } catch {
      // ignore audio context restrictions
    }
  }, []);

  const handleVerifyPayload = useCallback(
    async (raw: string) => {
      if (!raw.trim() || verifyingRef.current) return;
      verifyingRef.current = true;
      setScanningBusy(true);
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          window.setTimeout(() => {
            reject(
              new Error(
                'Server cavabı gecikir. İnternet bağlantısını yoxlayıb yenidən skan edin.'
              )
            );
          }, 10000);
        });
        const res = await Promise.race([
          verifyAndCheckInTicket(raw, staffNameRef.current),
          timeoutPromise,
        ]);
        setScanResult(res);
        playVerdictFeedback(res.verdict);
      } catch (err) {
        setScanResult({
          verdict: 'invalid',
          title: 'YOXLAMA XƏTASI',
          message: err instanceof Error ? err.message : 'Bilet yoxlanılarkən xəta baş verdi.',
          ticket: null,
        });
        playVerdictFeedback('invalid');
      } finally {
        verifyingRef.current = false;
        setScanningBusy(false);
      }
    },
    [playVerdictFeedback]
  );

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Bu brauzer mühitində kamera API-si mövcud deyil. Saytı birbaşa brauzerdə açın və ya şəkildən oxudun.'
      );
      return;
    }

    let stream: MediaStream | null = null;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (primaryErr) {
        const errName = primaryErr instanceof Error ? primaryErr.name : '';
        if (
          errName === 'OverconstrainedError' ||
          errName === 'ConstraintNotSatisfiedError' ||
          errName === 'NotFoundError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw primaryErr;
        }
      }

      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'SecurityError') {
        if (isEmbeddedIframe) {
          setCameraError(
            'Önizləmə pəncərəsi (iframe) daxilində brauzer kamera icazəsi pəncərəsini açmağa icazə vermir. Kameranı aktiv etmək üçün sağdakı "Yeni Tabda Aç" düyməsi ilə /nezaret səhifəsini birbaşa açın.'
          );
        } else {
          setCameraError(
            'Kameraya icazə verilmədi. Brauzerin ünvan sətrindəki kamera/kilid işarəsindən icazəni aktiv edin və yenidən yoxlayın.'
          );
        }
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError(
          'Cihazda kamera tapılmadı. Telefonunuzdan /nezaret səhifəsini açın və ya aşağıdan QR şəkli yükləyin.'
        );
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setCameraError(
          'Kamera başqa proqram tərəfindən istifadə olunur. Digər proqramları bağlayıb yenidən cəhd edin.'
        );
      } else {
        setCameraError('Kamera işə salına bilmədi. QR şəkli yükləyin və ya kodu əllə daxil edin.');
      }
    }
  };

  // Attach MediaStream cleanly once <video> mounts and run throttled low-CPU QR loop
  useEffect(() => {
    if (!cameraActive) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    const tryPlay = () => {
      void video.play().catch(() => {});
    };
    video.addEventListener('loadedmetadata', tryPlay);
    tryPlay();

    const detector =
      typeof window.BarcodeDetector === 'function'
        ? new window.BarcodeDetector({ formats: ['qr_code'] })
        : null;

    let cancelled = false;
    let busyFrame = false;
    let lastScanAt = 0;
    let frameCounter = 0;
    let cachedCtx: CanvasRenderingContext2D | null = null;
    const SCAN_INTERVAL_MS = 140;

    const triggerDecoded = (value: string) => {
      const now = Date.now();
      if (
        value !== lastDecodedRef.current.payload ||
        now - lastDecodedRef.current.at > 2500
      ) {
        lastDecodedRef.current = { payload: value, at: now };
        void handleVerifyPayload(value);
      }
    };

    const scanFrame = async (ts: number) => {
      if (cancelled) return;

      if (ts - lastScanAt >= SCAN_INTERVAL_MS && !busyFrame && !verifyingRef.current) {
        const v = videoRef.current;
        const canvas = canvasRef.current;

        if (v && canvas && v.readyState >= v.HAVE_CURRENT_DATA && v.videoWidth > 0) {
          lastScanAt = ts;
          busyFrame = true;
          frameCounter += 1;
          try {
            let nativeRan = false;
            let foundNativeValue = false;
            if (detector) {
              try {
                const found = await detector.detect(v);
                nativeRan = true;
                if (found.length > 0 && found[0].rawValue) {
                  foundNativeValue = true;
                  triggerDecoded(found[0].rawValue);
                }
              } catch {
                nativeRan = false;
              }
            }

            if (!nativeRan || (!foundNativeValue && frameCounter % 3 === 0)) {
              if (!cachedCtx) {
                cachedCtx = canvas.getContext('2d', { willReadFrequently: true });
              }
              if (cachedCtx) {
                const maxDim = Math.max(v.videoWidth, v.videoHeight);
                const scale = maxDim > 640 ? 640 / maxDim : 1;
                const targetW = Math.max(1, Math.round(v.videoWidth * scale));
                const targetH = Math.max(1, Math.round(v.videoHeight * scale));
                if (canvas.width !== targetW || canvas.height !== targetH) {
                  canvas.width = targetW;
                  canvas.height = targetH;
                }
                cachedCtx.drawImage(v, 0, 0, targetW, targetH);
                const imageData = cachedCtx.getImageData(0, 0, targetW, targetH);
                const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                  inversionAttempts: frameCounter % 5 === 0 ? 'attemptBoth' : 'dontInvert',
                });
                if (decoded && decoded.data) {
                  triggerDecoded(decoded.data);
                }
              }
            }
          } finally {
            busyFrame = false;
          }
        }
      }

      if (!cancelled) {
        rafRef.current = requestAnimationFrame((nextTs) => {
          void scanFrame(nextTs);
        });
      }
    };

    rafRef.current = requestAnimationFrame((ts) => {
      void scanFrame(ts);
    });

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', tryPlay);
      cancelAnimationFrame(rafRef.current);
    };
  }, [cameraActive, handleVerifyPayload]);

  const decodeQrFromFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = Math.max(img.width, img.height);
          const scale = maxDim > 1000 ? 1000 / maxDim : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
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
    },
    [handleVerifyPayload]
  );

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) decodeQrFromFile(file);
    e.target.value = '';
  };

  // Support Ctrl+V image paste of QR screenshots
  useEffect(() => {
    if (!isOpen || (role !== 'admin' && role !== 'gate')) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            decodeQrFromFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, role, decodeQrFromFile]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError('');
    try {
      const cred = await signInWithCodeAndPassword(loginCode, loginPassword);
      const resolved = await resolveUserRole(cred.user);
      setRole(resolved.role);
      setStaffDisplayName(resolved.displayName || resolved.accessCode || 'Nəzarətçi');
      setLoginPassword('');
    } catch (err) {
      setLoginError(getAuthErrorMessage(err));
    } finally {
      setLoginBusy(false);
    }
  };

  const { usedCount, validCount, recentUsed } = useMemo(() => {
    const used = tickets.filter((t) => t.status === 'used');
    const valid = tickets.filter((t) => t.status === 'valid');
    return {
      usedCount: used.length,
      validCount: valid.length,
      recentUsed: used.slice(0, 8),
    };
  }, [tickets]);

  if (!isOpen) return null;

  return (
    <div
      className={
        standalone
          ? 'min-h-screen bg-[#060405] text-[#F3ECEA] p-4 sm:p-8'
          : 'fixed inset-0 z-50 bg-[#040203]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8'
      }
    >
      <div className="max-w-5xl mx-auto bg-[#0D0709] border border-[#9E1B2B]/65 p-6 sm:p-9 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#E0485A]">
              UÇURUM · NƏZARƏT-BURAXILIŞ SİSTEMİ
            </p>
            <h1 className="mt-1 font-display text-3xl text-[#F3ECEA]">Qapı QR Bilet Yoxlanışı</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/15 hover:border-[#E0485A] text-xs text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Çıxış {staffDisplayName ? `(${staffDisplayName})` : ''}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/15 text-xs text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sayta Qayıt</span>
            </button>
          </div>
        </div>

        {/* Auth Gate: Code + Password */}
        {authLoading ? (
          <p className="text-sm text-[#A89C9E] py-12 text-center">Yoxlanılır...</p>
        ) : !user ? (
          <div className="py-8 max-w-md mx-auto space-y-6">
            <div className="text-center space-y-2">
              <KeyRound className="w-10 h-10 text-[#E0485A] mx-auto" aria-hidden="true" />
              <h2 className="font-display text-2xl text-[#F3ECEA]">Nəzarətçi Girişi</h2>
              <p className="text-xs sm:text-sm text-[#A89C9E]">
                Qapıda QR kodlu biletləri skan etmək üçün admin tərəfindən verilən giriş kodunuzu
                və parolunuzu daxil edin.
              </p>
            </div>

            <form
              onSubmit={(e) => void handleLogin(e)}
              className="bg-[#060405] border border-white/12 p-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="gate-login-code"
                  className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
                >
                  Giriş Kodu
                </label>
                <input
                  id="gate-login-code"
                  type="text"
                  required
                  autoComplete="username"
                  value={loginCode}
                  onChange={(e) => setLoginCode(e.target.value)}
                  placeholder="Məs: nezaret1"
                  className="w-full min-h-[44px] px-3.5 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] font-mono text-sm text-[#F3ECEA] outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="gate-login-password"
                  className="block text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
                >
                  Parol
                </label>
                <div className="relative">
                  <input
                    id="gate-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] pl-3.5 pr-11 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] text-sm text-[#F3ECEA] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Parolu gizlət' : 'Parolu göstər'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {loginError && (
                <p className="text-xs text-[#FCA5A5] leading-relaxed bg-[#230B0E] border border-[#DC2626]/40 p-3">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full min-h-[46px] px-7 inline-flex items-center justify-center gap-2.5 bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-60 text-[#F3ECEA] text-xs tracking-[0.2em] uppercase cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{loginBusy ? 'Yoxlanılır...' : 'Daxil Ol'}</span>
              </button>
            </form>
          </div>
        ) : role !== 'admin' && role !== 'gate' ? (
          <div className="py-12 text-center space-y-4 max-w-md mx-auto">
            <ShieldAlert className="w-10 h-10 text-[#DC2626] mx-auto" aria-hidden="true" />
            <h2 className="font-display text-2xl text-[#F3ECEA]">İcazə Məhduddur</h2>
            <p className="text-sm text-[#A89C9E]">
              Bu hesab nəzarətçi və ya admin siyahısında deyil. Admin panelindən bu hesaba
              «Nəzarətçi» icazəsi verilməlidir.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Live Door Counters */}
            <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-5">
              <div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#A89C9E]">
                  Cəmi Təsdiqli Bilet
                </p>
                <p className="mt-1 font-display text-3xl text-[#F3ECEA] tabular-nums">
                  {tickets.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#4ADE80]">
                  Zala Daxil Olan
                </p>
                <p className="mt-1 font-display text-3xl text-[#F3ECEA] tabular-nums">
                  {usedCount}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                  Gözlənilən (İstifadəsiz)
                </p>
                <p className="mt-1 font-display text-3xl text-[#F3ECEA] tabular-nums">
                  {validCount}
                </p>
              </div>
            </div>

            {/* Scanner + Manual Check Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Camera + Manual Box */}
              <div className="lg:col-span-6 space-y-5">
                <div className="bg-[#060405] border border-white/12 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <p className="text-xs tracking-[0.2em] uppercase text-[#E0485A]">
                      Kamera Skaneri
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {!cameraActive ? (
                        <button
                          type="button"
                          onClick={() => void startCamera()}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[#9E1B2B] hover:bg-[#B91C2E] text-xs tracking-[0.16em] uppercase text-[#F3ECEA] cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kameranı Aç</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 border border-white/20 text-xs tracking-[0.16em] uppercase text-[#F3ECEA] cursor-pointer"
                        >
                          <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Dayandır</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[40px] px-3.5 inline-flex items-center gap-2 border border-white/15 hover:border-[#E0485A] text-xs text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Şəkildən Oxu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSoundEnabled((v) => !v)}
                        title={soundEnabled ? 'Səs siqnalını bağla' : 'Səs siqnalını aç'}
                        aria-label={soundEnabled ? 'Səs siqnalını bağla' : 'Səs siqnalını aç'}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-white/15 hover:border-[#E0485A] text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                      >
                        {soundEnabled ? (
                          <Volume2 className="w-4 h-4 text-[#E0485A]" aria-hidden="true" />
                        ) : (
                          <VolumeX className="w-4 h-4" aria-hidden="true" />
                        )}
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
                    <div className="relative aspect-[4/3] bg-black overflow-hidden border border-[#B91C2E]">
                      <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <canvas ref={canvasRef} className="hidden" />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-10 border-2 border-[#E0485A]/70"
                      />
                      {scanningBusy && (
                        <div className="absolute inset-x-0 bottom-3 flex justify-center pointer-events-none">
                          <span className="px-3 py-1 bg-[#060405]/85 border border-[#E0485A] font-mono text-[11px] uppercase tracking-[0.16em] text-[#F06A78]">
                            Yoxlanılır...
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="min-h-[210px] bg-[#0A0507] border border-dashed border-white/12 flex flex-col items-center justify-center p-6 text-center text-xs text-[#A89C9E] space-y-3">
                      <QrCode className="w-9 h-9 text-[#E0485A]" aria-hidden="true" />
                      <p>
                        Qapıda bileti yoxlamaq üçün kameranı açın, QR şəkli yükləyin və ya ekran
                        şəklini yapışdırın (Ctrl+V).
                      </p>
                      {cameraError && (
                        <div className="bg-[#230B0E] border border-[#DC2626]/40 p-3.5 space-y-2.5 text-left w-full">
                          <p className="text-[#FCA5A5] leading-relaxed">{cameraError}</p>
                          <a
                            href="/nezaret"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#9E1B2B] hover:bg-[#B91C2E] text-[#F3ECEA] text-[11px] uppercase tracking-[0.14em]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Yeni Tabda Aç (Kamera Üçün)</span>
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Manual Code Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleVerifyPayload(manualInput);
                  }}
                  className="bg-[#060405] border border-white/12 p-5 space-y-3"
                >
                  <label
                    htmlFor="gate-manual-code"
                    className="block text-xs tracking-[0.2em] uppercase text-[#A89C9E]"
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
                      className="flex-1 min-h-[44px] px-3.5 bg-[#0D0709] border border-white/15 focus:border-[#B91C2E] font-mono text-xs text-[#F3ECEA] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={scanningBusy || !manualInput.trim()}
                      className="min-h-[44px] px-5 bg-[#B91C2E] hover:bg-[#D1283C] disabled:opacity-50 text-[#F3ECEA] text-xs tracking-[0.18em] uppercase font-semibold inline-flex items-center gap-2 cursor-pointer"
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
                  <div className="bg-[#060405] border border-white/10 p-8 text-center space-y-3">
                    <p className="text-xs tracking-[0.22em] uppercase text-[#E0485A]">
                      YOXLAMA NƏTİCƏSİ
                    </p>
                    <p className="text-sm text-[#A89C9E]">
                      QR kod oxunduqdan dərhal sonra biletin həqiqiliyi, qonağın yerləri və əvvəl
                      istifadə edilib-edilmədiyi burada göstəriləcək.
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
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl text-[#F3ECEA]">
                          {scanResult.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#D1FAE5]/85">{scanResult.message}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                          Qonaq
                        </p>
                        <p className="mt-1 text-sm font-medium text-[#F3ECEA]">
                          {scanResult.ticket.holderName}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                          Yerlər
                        </p>
                        <p className="mt-1 font-mono text-sm text-[#4ADE80]">
                          {scanResult.ticket.seats.join(', ')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                          Seans
                        </p>
                        <p className="mt-1 text-[#F3ECEA]">{scanResult.ticket.showtimeLabel}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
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
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl text-[#F3ECEA]">
                          {scanResult.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#FECACA]">{scanResult.message}</p>
                      </div>
                    </div>

                    <div className="bg-[#060405]/80 border border-[#DC2626]/50 p-4 flex items-center gap-3">
                      <Clock className="w-5 h-5 text-[#FCA5A5] shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-[10px] tracking-[0.2em] uppercase text-[#FCA5A5]">
                          Sonuncu Dəfə İstifadə Olunduğu Tarix və Saat
                        </p>
                        <p className="mt-1 font-mono text-base font-semibold text-[#F3ECEA] tabular-nums">
                          {scanResult.lastUsedTimeLabel}
                        </p>
                        {scanResult.ticket.checkedInBy && (
                          <p className="mt-0.5 text-[11px] text-[#A89C9E]">
                            Yoxlayan: {scanResult.ticket.checkedInBy}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                          Bilet Sahibi
                        </p>
                        <p className="mt-1 text-[#F3ECEA]">{scanResult.ticket.holderName}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                          Yerlər
                        </p>
                        <p className="mt-1 font-mono text-[#F06A78]">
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
                        <h3 className="mt-1 font-display text-2xl sm:text-3xl text-[#F3ECEA]">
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
              <p className="text-xs tracking-[0.22em] uppercase text-[#E0485A]">
                Son Qapı Girişləri Tarixçəsi
              </p>
              {recentUsed.length === 0 ? (
                <p className="text-xs text-[#A89C9E]">Hələ qapıdan giriş qeydə alınmayıb.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] tracking-[0.18em] uppercase text-[#A89C9E]">
                        <th className="py-2.5 pr-4">Bilet Kodu</th>
                        <th className="py-2.5 pr-4">Qonaq</th>
                        <th className="py-2.5 pr-4">Yerlər</th>
                        <th className="py-2.5 pr-4">İstifadə Saatı</th>
                        <th className="py-2.5">Nəzarətçi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentUsed.map((t) => (
                        <tr key={t.ticketId} className="border-b border-white/6 text-[#F3ECEA]">
                          <td className="py-2.5 pr-4 font-mono text-[#F06A78] tabular-nums">
                            {t.ticketId}
                          </td>
                          <td className="py-2.5 pr-4">{t.holderName}</td>
                          <td className="py-2.5 pr-4 font-mono">{t.seats.join(', ')}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-[#4ADE80]">
                            {formatAzeTimestamp(t.checkedInAt)}
                          </td>
                          <td className="py-2.5 text-[#A89C9E]">{t.checkedInBy || '—'}</td>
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
