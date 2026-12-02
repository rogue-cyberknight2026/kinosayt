import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
  Flashlight,
  History,
  KeyRound,
  ListChecks,
  LogIn,
  LogOut,
  Maximize2,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Ticket,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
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
import { filmConfig } from '../config/filmConfig';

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

type GateBottomTab = 'guests' | 'history';
type GuestStatusFilter = 'all' | 'valid' | 'used';

interface ShiftLogEntry {
  id: string;
  atLabel: string;
  verdict: GateScanResult['verdict'];
  title: string;
  ticketId: string;
  holderName: string;
  seatsLabel: string;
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
  const [resultPopupOpen, setResultPopupOpen] = useState(false);
  const [tickets, setTickets] = useState<DigitalTicketDoc[]>([]);
  const [shiftLog, setShiftLog] = useState<ShiftLogEntry[]>([]);

  const [selectedShowtimeId, setSelectedShowtimeId] = useState<string>('all');
  const [bottomTab, setBottomTab] = useState<GateBottomTab>('guests');
  const [guestSearch, setGuestSearch] = useState('');
  const [guestFilter, setGuestFilter] = useState<GuestStatusFilter>('all');

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isEmbeddedIframe, setIsEmbeddedIframe] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const verifyingRef = useRef(false);
  const resultPopupOpenRef = useRef(false);
  const staffNameRef = useRef('Nəzarətçi');
  const soundEnabledRef = useRef(true);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastDecodedRef = useRef<{ payload: string; at: number }>({ payload: '', at: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    staffNameRef.current = staffDisplayName || 'Nəzarətçi';
  }, [staffDisplayName]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    resultPopupOpenRef.current = resultPopupOpen;
  }, [resultPopupOpen]);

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
    setTorchSupported(false);
    setTorchEnabled(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanResult(null);
      setResultPopupOpen(false);
    }
    return () => {
      stopCamera();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [isOpen, stopCamera]);

  useEffect(() => {
    if (!resultPopupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setResultPopupOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resultPopupOpen]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playVerdictFeedback = useCallback(
    (verdict: GateScanResult['verdict']) => {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(verdict === 'approved_entry' ? [60, 40, 90] : [130, 60, 140]);
        }
      } catch {
        // ignore vibration unavailability
      }
      if (!soundEnabledRef.current) return;

      const ctx = ensureAudioContext();
      if (!ctx) return;

      try {
        const startAt = ctx.currentTime + 0.01;
        const scheduleTone = (
          freq: number,
          offset: number,
          duration: number,
          type: OscillatorType,
          peakGain: number,
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, startAt + offset);

          gain.gain.setValueAtTime(0.0001, startAt + offset);
          gain.gain.exponentialRampToValueAtTime(peakGain, startAt + offset + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + duration);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startAt + offset);
          osc.stop(startAt + offset + duration + 0.02);
        };

        if (verdict === 'approved_entry') {
          scheduleTone(1046.5, 0, 0.14, 'sine', 0.22);
          scheduleTone(1567.98, 0.11, 0.24, 'sine', 0.26);
        } else if (verdict === 'already_used') {
          scheduleTone(370, 0, 0.14, 'triangle', 0.24);
          scheduleTone(277.18, 0.15, 0.22, 'triangle', 0.24);
        } else {
          scheduleTone(220, 0, 0.15, 'sawtooth', 0.14);
          scheduleTone(164.81, 0.16, 0.24, 'sawtooth', 0.14);
        }
      } catch {
        // ignore audio context playback errors
      }
    },
    [ensureAudioContext],
  );

  const appendShiftLog = useCallback((res: GateScanResult) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    setShiftLog((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        atLabel: `${hh}:${mm}:${ss}`,
        verdict: res.verdict,
        title: res.title,
        ticketId: res.ticket?.ticketId || '—',
        holderName: res.ticket?.holderName || 'Naməlum',
        seatsLabel: res.ticket?.seats.join(', ') || '—',
      },
      ...prev.slice(0, 14),
    ]);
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
                'Server cavabı gecikir. İnternet bağlantısını yoxlayıb yenidən skan edin.',
              ),
            );
          }, 10000);
        });
        const res = await Promise.race([
          verifyAndCheckInTicket(raw, staffNameRef.current),
          timeoutPromise,
        ]);
        setScanResult(res);
        setResultPopupOpen(true);
        appendShiftLog(res);
        playVerdictFeedback(res.verdict);
      } catch (err) {
        const errRes: GateScanResult = {
          verdict: 'invalid',
          title: 'YOXLAMA XƏTASI',
          message: err instanceof Error ? err.message : 'Bilet yoxlanılarkən xəta baş verdi.',
          ticket: null,
        };
        setScanResult(errRes);
        setResultPopupOpen(true);
        appendShiftLog(errRes);
        playVerdictFeedback('invalid');
      } finally {
        verifyingRef.current = false;
        setScanningBusy(false);
      }
    },
    [appendShiftLog, playVerdictFeedback],
  );

  const startCamera = useCallback(
    async (targetFacing: 'environment' | 'user' = facingMode) => {
      ensureAudioContext();
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Bu brauzer mühitində kamera API-si mövcud deyil. Saytı birbaşa brauzerdə açın və ya şəkildən oxudun.',
        );
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      let stream: MediaStream | null = null;
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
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

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
            setTorchSupported(Boolean(caps.torch));
          } catch {
            setTorchSupported(false);
          }
        } else {
          setTorchSupported(false);
        }
        setTorchEnabled(false);

        streamRef.current = stream;
        setCameraActive(true);
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'SecurityError') {
          if (isEmbeddedIframe) {
            setCameraError(
              'Önizləmə pəncərəsi (iframe) daxilində brauzer kamera icazəsi pəncərəsini açmağa icazə vermir. Kameranı aktiv etmək üçün yuxarıdakı "Yeni Tabda Aç" düyməsi ilə /nezaret səhifəsini birbaşa açın.',
            );
          } else {
            setCameraError(
              'Kameraya icazə verilmədi. Brauzerin ünvan sətrindəki kamera/kilid işarəsindən icazəni aktiv edin və yenidən yoxlayın.',
            );
          }
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            'Cihazda kamera tapılmadı. Telefonunuzdan /nezaret səhifəsini açın və ya şəkildən oxudun.',
          );
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setCameraError(
            'Kamera başqa proqram tərəfindən istifadə olunur. Digər proqramları bağlayıb yenidən cəhd edin.',
          );
        } else {
          setCameraError('Kamera işə salına bilmədi. QR şəkli yükləyin və ya kodu əllə daxil edin.');
        }
      }
    },
    [ensureAudioContext, facingMode, isEmbeddedIframe],
  );

  const handleToggleFacing = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (cameraActive) {
      void startCamera(nextFacing);
    }
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchEnabled;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet & { torch?: boolean }],
      });
      setTorchEnabled(next);
    } catch {
      setTorchSupported(false);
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

      if (
        ts - lastScanAt >= SCAN_INTERVAL_MS &&
        !busyFrame &&
        !verifyingRef.current &&
        !resultPopupOpenRef.current
      ) {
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
  }, [cameraActive, facingMode, handleVerifyPayload]);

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
            const failRes: GateScanResult = {
              verdict: 'invalid',
              title: 'QR KOD OXUNMADI',
              message: 'Seçilən şəkildə etibarlı QR kod aşkar edilmədi.',
              ticket: null,
            };
            setScanResult(failRes);
            setResultPopupOpen(true);
            appendShiftLog(failRes);
            playVerdictFeedback('invalid');
          }
        };
        if (typeof reader.result === 'string') img.src = reader.result;
      };
      reader.readAsDataURL(file);
    },
    [appendShiftLog, handleVerifyPayload, playVerdictFeedback],
  );

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    ensureAudioContext();
    const file = e.target.files?.[0];
    if (file) decodeQrFromFile(file);
    e.target.value = '';
  };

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

  const activeScopedTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (t.status === 'cancelled') return false;
      if (selectedShowtimeId !== 'all' && t.showtimeId !== selectedShowtimeId) return false;
      return true;
    });
  }, [tickets, selectedShowtimeId]);

  const { usedCount, validCount, totalSeatsCount, usedSeatsCount, entryPct, recentUsed } =
    useMemo(() => {
      const used = activeScopedTickets.filter((t) => t.status === 'used');
      const valid = activeScopedTickets.filter((t) => t.status === 'valid');
      const totSeats = activeScopedTickets.reduce((acc, t) => acc + t.seats.length, 0);
      const inSeats = used.reduce((acc, t) => acc + t.seats.length, 0);
      const pct =
        activeScopedTickets.length > 0
          ? Math.round((used.length / activeScopedTickets.length) * 100)
          : 0;

      const sortedRecent = [...used].sort((a, b) => {
        const am = a.checkedInAt?.toMillis() ?? 0;
        const bm = b.checkedInAt?.toMillis() ?? 0;
        return bm - am;
      });

      return {
        usedCount: used.length,
        validCount: valid.length,
        totalSeatsCount: totSeats,
        usedSeatsCount: inSeats,
        entryPct: pct,
        recentUsed: sortedRecent.slice(0, 25),
      };
    }, [activeScopedTickets]);

  const filteredGuestTickets = useMemo(() => {
    const q = guestSearch.trim().toLowerCase();
    return activeScopedTickets.filter((t) => {
      if (guestFilter !== 'all' && t.status !== guestFilter) return false;
      if (!q) return true;
      return (
        t.holderName.toLowerCase().includes(q) ||
        t.ticketId.toLowerCase().includes(q) ||
        t.orderCode.toLowerCase().includes(q) ||
        t.seats.join(',').toLowerCase().includes(q)
      );
    });
  }, [activeScopedTickets, guestFilter, guestSearch]);

  if (!isOpen) return null;

  return (
    <div
      className={
        standalone
          ? 'relative min-h-screen bg-[#060405] text-[#F3ECEA] p-4 sm:p-8 overflow-x-hidden'
          : 'fixed inset-0 z-50 bg-[#040203]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8'
      }
    >
      {/* Subtle studio ambient crimson backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-75"
        style={{
          background:
            'radial-gradient(960px circle at 50% -10%, rgba(158, 27, 43, 0.16), transparent 60%)',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto rounded-2xl bg-[#0B0608]/95 backdrop-blur-xl border border-[#9E1B2B]/45 shadow-[0_28px_90px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top crimson highlight line */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#E0485A] to-transparent opacity-80"
        />

        <div className="p-5 sm:p-8 lg:p-10 space-y-7">
          {/* Executive Header */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#9E1B2B]/20 border border-[#E0485A]/40 font-mono text-[9px] tracking-[0.22em] uppercase text-[#E0485A]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
                  UÇURUM · NƏZARƏT-BURAXILIŞ SİSTEMİ
                </span>
                {(role === 'admin' || role === 'gate') && shiftLog.length > 0 && (
                  <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#A89C9E]">
                    · Bu növbədə {shiftLog.length} yoxlama
                  </span>
                )}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl text-[#F3ECEA] tracking-tight">
                Qapı QR Bilet Yoxlanışı
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(role === 'admin' || role === 'gate') && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      ensureAudioContext();
                      setSoundEnabled((v) => !v);
                    }}
                    title={soundEnabled ? 'Səs siqnalını bağla' : 'Səs siqnalını aç'}
                    aria-label={soundEnabled ? 'Səs siqnalını bağla' : 'Səs siqnalını aç'}
                    className={`min-h-[42px] px-3.5 rounded-xl inline-flex items-center gap-2 border text-xs transition-colors cursor-pointer ${
                      soundEnabled
                        ? 'bg-[#170A0E] border-[#E0485A]/45 text-[#F3ECEA]'
                        : 'bg-[#130A0D] border-white/12 text-[#A89C9E]'
                    }`}
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#E0485A]" aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {soundEnabled ? 'Səs Açıq' : 'Səssiz'}
                    </span>
                  </button>

                  {isEmbeddedIframe && (
                    <a
                      href="/nezaret"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-3.5 rounded-xl inline-flex items-center gap-2 bg-[#130A0D] border border-white/12 hover:border-[#E0485A]/60 text-xs text-[#E5DADC] hover:text-[#F3ECEA] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                      <span className="hidden sm:inline">Yeni Tabda Aç</span>
                    </a>
                  )}
                </>
              )}

              {user && (
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#130A0D] border border-white/12 hover:border-[#E0485A]/60 text-xs text-[#E5DADC] hover:text-[#F3ECEA] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#E0485A]" aria-hidden="true" />
                  <span>Çıxış {staffDisplayName ? `(${staffDisplayName})` : ''}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#130A0D] border border-white/12 hover:border-white/30 text-xs text-[#A89C9E] hover:text-[#F3ECEA] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sayta Qayıt</span>
              </button>
            </div>
          </header>

          {/* Auth Gate: Code + Password */}
          {authLoading ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 rounded-full border-2 border-[#9E1B2B] border-t-[#E0485A] animate-spin mx-auto" />
              <p className="font-mono text-xs tracking-[0.2em] uppercase text-[#A89C9E]">
                Sessiya yoxlanılır...
              </p>
            </div>
          ) : !user ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="py-8 max-w-md mx-auto space-y-6"
            >
              <div className="text-center space-y-2.5">
                <div className="w-14 h-14 rounded-2xl bg-[#9E1B2B]/18 border border-[#9E1B2B]/50 flex items-center justify-center mx-auto">
                  <KeyRound className="w-7 h-7 text-[#E0485A]" aria-hidden="true" />
                </div>
                <h2 className="font-display text-3xl text-[#F3ECEA]">Nəzarətçi Girişi</h2>
                <p className="text-xs sm:text-sm text-[#A89C9E]">
                  Qapıda QR kodlu biletləri skan etmək üçün admin tərəfindən verilən giriş
                  kodunuzu və parolunuzu daxil edin.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleLogin(e)}
                className="rounded-2xl bg-[#070405] border border-white/12 p-6 sm:p-7 space-y-4 shadow-xl"
              >
                <div>
                  <label
                    htmlFor="gate-login-code"
                    className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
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
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-sm text-[#F3ECEA] outline-none transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="gate-login-password"
                    className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mb-1.5"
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
                      className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] text-sm text-[#F3ECEA] outline-none transition-colors"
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
                  <p className="rounded-xl text-xs text-[#FCA5A5] leading-relaxed bg-[#230B0E] border border-[#DC2626]/40 p-3">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loginBusy}
                  className="w-full min-h-[48px] px-7 rounded-xl inline-flex items-center justify-center gap-2.5 bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-60 text-[#F3ECEA] font-mono text-xs tracking-[0.2em] uppercase shadow-[0_10px_28px_rgba(158,27,43,0.35)] transition-all cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{loginBusy ? 'Yoxlanılır...' : 'Daxil Ol'}</span>
                </button>
              </form>
            </motion.div>
          ) : role !== 'admin' && role !== 'gate' ? (
            <div className="py-12 text-center space-y-4 max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#DC2626]/15 border border-[#DC2626]/40 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7 text-[#F87171]" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl text-[#F3ECEA]">İcazə Məhduddur</h2>
              <p className="text-sm text-[#A89C9E]">
                Bu hesab nəzarətçi və ya admin siyahısında deyil. Admin panelindən bu hesaba
                «Nəzarətçi» icazəsi verilməlidir.
              </p>
            </div>
          ) : (
            <div className="space-y-7">
              {/* Showtime Filter Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E] mr-1">
                    Seans Filtri:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedShowtimeId('all')}
                    className={`min-h-[36px] px-3.5 rounded-lg text-[11px] font-mono uppercase tracking-[0.12em] transition-all cursor-pointer ${
                      selectedShowtimeId === 'all'
                        ? 'bg-[#9E1B2B] text-[#F3ECEA] border border-[#E0485A]/50'
                        : 'bg-[#120A0D] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                    }`}
                  >
                    Hamısı ({tickets.filter((t) => t.status !== 'cancelled').length})
                  </button>
                  {filmConfig.premiere.showtimes.map((st) => {
                    const countForShowtime = tickets.filter(
                      (t) => t.status !== 'cancelled' && t.showtimeId === st.id,
                    ).length;
                    const active = selectedShowtimeId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedShowtimeId(st.id)}
                        className={`min-h-[36px] px-3.5 rounded-lg text-[11px] transition-all cursor-pointer ${
                          active
                            ? 'bg-[#9E1B2B] text-[#F3ECEA] border border-[#E0485A]/50'
                            : 'bg-[#120A0D] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                        }`}
                      >
                        <span className="font-medium">{st.tag}</span>
                        <span className="ml-1.5 font-mono text-[10px] opacity-80">
                          ({countForShowtime})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Elevated Door KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="rounded-xl bg-[#070405] border border-white/10 p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                      Cəmi Aktiv Bilet
                    </p>
                    <Ticket className="w-4 h-4 text-[#E0485A]" aria-hidden="true" />
                  </div>
                  <p className="font-display text-3xl text-[#F3ECEA] tabular-nums">
                    {activeScopedTickets.length}
                  </p>
                  <p className="font-mono text-[11px] text-[#A89C9E] tabular-nums">
                    Cəmi {totalSeatsCount} oturacaq
                  </p>
                </div>

                <div className="rounded-xl bg-[#070405] border border-[#16A34A]/30 p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#4ADE80]">
                      Zala Daxil Olan
                    </p>
                    <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p className="font-display text-3xl text-[#F3ECEA] tabular-nums">{usedCount}</p>
                    <span className="font-mono text-xs text-[#4ADE80] tabular-nums">
                      ({usedSeatsCount} yer)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#16A34A] transition-all duration-500"
                      style={{ width: `${Math.min(100, entryPct)}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#070405] border border-[#E0485A]/30 p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#E0485A]">
                      Qapıda Gözlənilən
                    </p>
                    <Clock className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                  </div>
                  <p className="font-display text-3xl text-[#F3ECEA] tabular-nums">{validCount}</p>
                  <p className="font-mono text-[11px] text-[#A89C9E]">Hələ giriş etməyib</p>
                </div>

                <div className="rounded-xl bg-[#070405] border border-white/10 p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                      Skaner Statusu
                    </p>
                    <QrCode
                      className={`w-4 h-4 ${cameraActive ? 'text-[#4ADE80]' : 'text-[#A89C9E]'}`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        cameraActive ? 'bg-[#4ADE80] animate-pulse' : 'bg-[#FBBF24]'
                      }`}
                    />
                    <p className="font-display text-2xl text-[#F3ECEA]">
                      {cameraActive ? 'Kamera Aktiv' : 'Gözləmədə'}
                    </p>
                  </div>
                  <p className="font-mono text-[11px] text-[#A89C9E]">
                    Səs: {soundEnabled ? 'Aktivdir' : 'Səssiz rejim'}
                  </p>
                </div>
              </div>

              {/* Scanner + Last Verdict Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Camera + Manual Code Box */}
                <div className="lg:col-span-6 space-y-5">
                  <div className="rounded-2xl bg-[#070405] border border-white/12 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div>
                        <p className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#E0485A]">
                          CANLI QR SKANER
                        </p>
                        <p className="text-xs text-[#A89C9E] mt-0.5">
                          Kamera, şəkil yükləmə və ya ekran şəkli yapışdırma (Ctrl+V)
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!cameraActive ? (
                          <button
                            type="button"
                            onClick={() => void startCamera()}
                            className="min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 bg-[#9E1B2B] hover:bg-[#B91C2E] font-mono text-[11px] tracking-[0.14em] uppercase text-[#F3ECEA] shadow-[0_6px_18px_rgba(158,27,43,0.35)] transition-colors cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Kameranı Aç</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={handleToggleFacing}
                              title="Ön / Arxa kameranı dəyiş"
                              aria-label="Ön və arxa kameranı dəyiş"
                              className="min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 bg-[#140A0D] border border-white/15 hover:border-[#E0485A] text-xs text-[#E5DADC] transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">Çevir</span>
                            </button>

                            {torchSupported && (
                              <button
                                type="button"
                                onClick={() => void handleToggleTorch()}
                                title="Fənər (işıq)"
                                aria-label="Fənəri aç və ya bağla"
                                className={`min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 border text-xs transition-colors cursor-pointer ${
                                  torchEnabled
                                    ? 'bg-[#FBBF24]/20 border-[#FBBF24] text-[#FDE68A]'
                                    : 'bg-[#140A0D] border-white/15 text-[#E5DADC] hover:border-white/30'
                                }`}
                              >
                                <Flashlight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={stopCamera}
                              className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-1.5 bg-[#1B090D] border border-[#DC2626]/50 hover:bg-[#2A0E14] font-mono text-[11px] tracking-[0.12em] uppercase text-[#FCA5A5] transition-colors cursor-pointer"
                            >
                              <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Dayandır</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[40px] px-3.5 rounded-xl inline-flex items-center gap-2 bg-[#140A0D] border border-white/15 hover:border-[#E0485A] text-xs text-[#E5DADC] hover:text-[#F3ECEA] transition-colors cursor-pointer"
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
                      <div className="relative aspect-[4/3] rounded-xl bg-black overflow-hidden border-2 border-[#9E1B2B]">
                        <video
                          ref={videoRef}
                          autoPlay
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        <canvas ref={canvasRef} className="hidden" />

                        {/* Reticle Corner Brackets + Laser Scan Sweep */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-8 sm:inset-12"
                        >
                          <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#E0485A] rounded-tl-md" />
                          <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#E0485A] rounded-tr-md" />
                          <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#E0485A] rounded-bl-md" />
                          <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#E0485A] rounded-br-md" />

                          {!resultPopupOpen && !scanningBusy && (
                            <motion.div
                              animate={{ y: ['8%', '92%', '8%'] }}
                              transition={{
                                duration: 2.2,
                                repeat: Infinity,
                                ease: 'easeInOut',
                              }}
                              className="absolute inset-x-2 h-[2px] bg-gradient-to-r from-transparent via-[#E0485A] to-transparent shadow-[0_0_12px_rgba(224,72,90,0.9)]"
                            />
                          )}
                        </div>

                        <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 backdrop-blur-sm">
                          <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
                          <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#F3ECEA]">
                            {resultPopupOpen ? 'Nəticə açıqdır' : 'Canlı Skan'}
                          </span>
                        </div>

                        {scanningBusy && (
                          <div className="absolute inset-x-0 bottom-3 flex justify-center pointer-events-none">
                            <span className="px-3.5 py-1.5 rounded-full bg-[#060405]/90 border border-[#E0485A] font-mono text-[11px] uppercase tracking-[0.16em] text-[#F06A78]">
                              Yoxlanılır...
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="min-h-[225px] rounded-xl bg-[#0A0507] border border-dashed border-white/14 flex flex-col items-center justify-center p-6 text-center text-xs text-[#A89C9E] space-y-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-[#9E1B2B]/15 border border-[#9E1B2B]/40 flex items-center justify-center">
                          <QrCode className="w-6 h-6 text-[#E0485A]" aria-hidden="true" />
                        </div>
                        <p className="max-w-sm leading-relaxed">
                          Qapıda bileti yoxlamaq üçün kameranı açın, QR şəkli yükləyin və ya ekran
                          şəklini yapışdırın (Ctrl+V).
                        </p>
                        {cameraError && (
                          <div className="rounded-xl bg-[#230B0E] border border-[#DC2626]/40 p-3.5 space-y-2.5 text-left w-full">
                            <p className="text-[#FCA5A5] leading-relaxed">{cameraError}</p>
                            <a
                              href="/nezaret"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9E1B2B] hover:bg-[#B91C2E] text-[#F3ECEA] text-[11px] uppercase tracking-[0.14em]"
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
                      ensureAudioContext();
                      void handleVerifyPayload(manualInput);
                    }}
                    className="rounded-2xl bg-[#070405] border border-white/12 p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="gate-manual-code"
                        className="block font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]"
                      >
                        Bilet Kodu və ya QR Mətni ilə Yoxla
                      </label>
                      <button
                        type="button"
                        onClick={() => playVerdictFeedback('approved_entry')}
                        className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#E0485A] hover:text-[#F06A78] cursor-pointer"
                      >
                        Səs Testi
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          id="gate-manual-code"
                          type="text"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder="Məs: TKT-... və ya UCR|TKT-...|QRT-..."
                          className="w-full min-h-[44px] pl-3.5 pr-9 rounded-xl bg-[#0D0709] border border-white/15 focus:border-[#E0485A] font-mono text-xs text-[#F3ECEA] outline-none transition-colors"
                        />
                        {manualInput && (
                          <button
                            type="button"
                            onClick={() => setManualInput('')}
                            aria-label="Kodu təmizlə"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={scanningBusy || !manualInput.trim()}
                        className="min-h-[44px] px-5 rounded-xl bg-[#9E1B2B] hover:bg-[#B91C2E] disabled:opacity-50 text-[#F3ECEA] font-mono text-xs tracking-[0.16em] uppercase font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{scanningBusy ? 'Yoxlanır...' : 'Yoxla'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Right Column: Last Verdict Summary + Shift Mini Feed */}
                <div className="lg:col-span-6 space-y-5">
                  {!scanResult ? (
                    <div className="rounded-2xl bg-[#070405] border border-white/10 p-8 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto">
                        <QrCode className="w-6 h-6 text-[#A89C9E]" aria-hidden="true" />
                      </div>
                      <p className="font-mono text-xs tracking-[0.22em] uppercase text-[#E0485A]">
                        SON YOXLAMA NƏTİCƏSİ
                      </p>
                      <p className="text-sm text-[#A89C9E] max-w-sm mx-auto leading-relaxed">
                        QR kod oxunduqdan dərhal sonra nəticə ekranın ortasında böyük pəncərədə və
                        səs siqnalı ilə açılacaq; xülasəsi də burada qalacaq.
                      </p>
                    </div>
                  ) : scanResult.verdict === 'approved_entry' ? (
                    <div className="rounded-2xl bg-[#081C11] border-2 border-[#16A34A] p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <CheckCircle2
                            className="w-7 h-7 text-[#4ADE80] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#4ADE80]">
                              SON SKAN · BURAXILIŞ İCAZƏSİ
                            </p>
                            <h3 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                              {scanResult.title}
                            </h3>
                            <p className="mt-1 text-xs sm:text-sm text-[#D1FAE5]/85">
                              {scanResult.message}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setResultPopupOpen(true)}
                          className="min-h-[34px] px-3 rounded-lg bg-black/35 border border-[#16A34A]/50 text-[11px] font-mono text-[#4ADE80] hover:bg-black/55 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>Böyüt</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
                        <div>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                            Qonaq
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#F3ECEA]">
                            {scanResult.ticket.holderName}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                            Yerlər
                          </p>
                          <p className="mt-1 font-mono text-sm font-semibold text-[#4ADE80]">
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
                    <div className="rounded-2xl bg-[#230B0E] border-2 border-[#DC2626] p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <ShieldAlert
                            className="w-7 h-7 text-[#F87171] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#FCA5A5]">
                              SON SKAN · TƏKRAR İSTİFADƏ BLOKLANDI
                            </p>
                            <h3 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                              {scanResult.title}
                            </h3>
                            <p className="mt-1 text-xs sm:text-sm text-[#FECACA]">
                              {scanResult.message}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setResultPopupOpen(true)}
                          className="min-h-[34px] px-3 rounded-lg bg-black/35 border border-[#DC2626]/50 text-[11px] font-mono text-[#FCA5A5] hover:bg-black/55 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>Böyüt</span>
                        </button>
                      </div>

                      <div className="rounded-xl bg-[#060405]/80 border border-[#DC2626]/50 p-3.5 flex items-center gap-3">
                        <Clock className="w-5 h-5 text-[#FCA5A5] shrink-0" aria-hidden="true" />
                        <div>
                          <p className="text-[10px] tracking-[0.2em] uppercase text-[#FCA5A5]">
                            Sonuncu Dəfə İstifadə Olunduğu Tarix və Saat
                          </p>
                          <p className="mt-1 font-mono text-sm font-semibold text-[#F3ECEA] tabular-nums">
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
                    <div className="rounded-2xl bg-[#230B0E] border-2 border-[#DC2626] p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <ShieldAlert
                            className="w-7 h-7 text-[#F87171] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#FCA5A5]">
                              GİRİŞ QADAĞANDIR
                            </p>
                            <h3 className="mt-1 font-display text-2xl text-[#F3ECEA]">
                              {scanResult.title}
                            </h3>
                            <p className="mt-1 text-xs sm:text-sm text-[#FECACA]">
                              {scanResult.message}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setResultPopupOpen(true)}
                          className="min-h-[34px] px-3 rounded-lg bg-black/35 border border-[#DC2626]/50 text-[11px] font-mono text-[#FCA5A5] hover:bg-black/55 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Maximize2 className="w-3 h-3" aria-hidden="true" />
                          <span>Böyüt</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Shift Mini Activity Log */}
                  <div className="rounded-2xl bg-[#070405] border border-white/10 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#A89C9E]">
                        Bu Növbədəki Yoxlamalar ({shiftLog.length})
                      </p>
                      {shiftLog.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShiftLog([])}
                          className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A89C9E] hover:text-[#F3ECEA] cursor-pointer"
                        >
                          Təmizlə
                        </button>
                      )}
                    </div>
                    {shiftLog.length === 0 ? (
                      <p className="text-xs text-[#A89C9E]">
                        Bu sessiyada hələ heç bir QR və ya bilet yoxlanmayıb.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                        {shiftLog.map((item) => (
                          <div
                            key={item.id}
                            className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-3 text-xs ${
                              item.verdict === 'approved_entry'
                                ? 'bg-[#081C11]/70 border-[#16A34A]/35'
                                : 'bg-[#21090C]/70 border-[#DC2626]/35'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#F3ECEA] truncate">
                                {item.holderName}{' '}
                                <span className="font-mono text-[11px] text-[#A89C9E]">
                                  · {item.seatsLabel}
                                </span>
                              </p>
                              <p className="font-mono text-[10px] text-[#A89C9E] truncate">
                                {item.title}
                              </p>
                            </div>
                            <span className="font-mono text-[11px] text-[#A89C9E] tabular-nums shrink-0">
                              {item.atLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Tabs: Guest Roster & Direct Check-in vs Door History */}
              <div className="pt-2 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBottomTab('guests')}
                      className={`min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 text-xs tracking-[0.14em] uppercase transition-all cursor-pointer ${
                        bottomTab === 'guests'
                          ? 'bg-[#9E1B2B] text-[#F3ECEA] shadow-[0_6px_16px_rgba(158,27,43,0.3)]'
                          : 'bg-[#120A0D] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Qonaq Siyahısı ({activeScopedTickets.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBottomTab('history')}
                      className={`min-h-[40px] px-4 rounded-xl inline-flex items-center gap-2 text-xs tracking-[0.14em] uppercase transition-all cursor-pointer ${
                        bottomTab === 'history'
                          ? 'bg-[#9E1B2B] text-[#F3ECEA] shadow-[0_6px_16px_rgba(158,27,43,0.3)]'
                          : 'bg-[#120A0D] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Son Qapı Girişləri ({recentUsed.length})</span>
                    </button>
                  </div>
                </div>

                {bottomTab === 'guests' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="relative flex-1 min-w-[230px]">
                        <Search
                          className="w-4 h-4 text-[#A89C9E] absolute left-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={guestSearch}
                          onChange={(e) => setGuestSearch(e.target.value)}
                          placeholder="Qonaq adı, yer (məs: A4), ödəniş və ya bilet kodu axtar..."
                          className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[#070405] border border-white/12 focus:border-[#E0485A] text-xs text-[#F3ECEA] outline-none transition-colors"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            { id: 'all', label: `Hamısı (${activeScopedTickets.length})` },
                            { id: 'valid', label: `Gözlənilən (${validCount})` },
                            { id: 'used', label: `Zala Keçib (${usedCount})` },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setGuestFilter(opt.id)}
                            className={`min-h-[36px] px-3 rounded-lg font-mono text-[11px] uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                              guestFilter === opt.id
                                ? 'bg-[#1F0B10] border border-[#E0485A] text-[#F3ECEA]'
                                : 'bg-[#070405] border border-white/10 text-[#A89C9E] hover:text-[#F3ECEA]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredGuestTickets.length === 0 ? (
                      <div className="rounded-xl bg-[#070405] border border-white/8 p-8 text-center text-xs text-[#A89C9E]">
                        Axtarışa uyğun bilet tapılmadı.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {filteredGuestTickets.map((t) => {
                          const isUsed = t.status === 'used';
                          return (
                            <div
                              key={t.ticketId}
                              className={`rounded-xl p-4 border-l-4 border bg-[#070405] flex flex-wrap items-center justify-between gap-3 ${
                                isUsed
                                  ? 'border-white/10 border-l-[#16A34A]'
                                  : 'border-white/12 border-l-[#E0485A]'
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs text-[#F06A78]">
                                    {t.ticketId}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full font-mono text-[9px] uppercase tracking-[0.14em] ${
                                      isUsed
                                        ? 'bg-[#16A34A]/15 text-[#4ADE80]'
                                        : 'bg-[#FBBF24]/15 text-[#FDE68A]'
                                    }`}
                                  >
                                    {isUsed ? 'Zala Keçib' : 'Gözlənilir'}
                                  </span>
                                </div>
                                <p className="text-sm font-medium text-[#F3ECEA] truncate">
                                  {t.holderName}
                                </p>
                                <p className="text-[11px] text-[#A89C9E]">
                                  Yerlər:{' '}
                                  <span className="font-mono text-[#F3ECEA]">
                                    {t.seats.join(', ')}
                                  </span>{' '}
                                  · {t.showtimeLabel}
                                </p>
                              </div>

                              {isUsed ? (
                                <span className="font-mono text-[11px] text-[#4ADE80] tabular-nums">
                                  {formatAzeTimestamp(t.checkedInAt)}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={scanningBusy}
                                  onClick={() => {
                                    ensureAudioContext();
                                    void handleVerifyPayload(t.ticketId);
                                  }}
                                  className="min-h-[38px] px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white font-mono text-[11px] uppercase tracking-[0.14em] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Zala Burax</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : recentUsed.length === 0 ? (
                  <div className="rounded-xl bg-[#070405] border border-white/8 p-8 text-center text-xs text-[#A89C9E]">
                    Seçilmiş filtr üzrə hələ qapıdan giriş qeydə alınmayıb.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#070405]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 font-mono text-[10px] tracking-[0.18em] uppercase text-[#A89C9E]">
                          <th className="py-3 px-4">Bilet Kodu</th>
                          <th className="py-3 px-4">Qonaq</th>
                          <th className="py-3 px-4">Seans</th>
                          <th className="py-3 px-4">Yerlər</th>
                          <th className="py-3 px-4">İstifadə Saatı</th>
                          <th className="py-3 px-4">Nəzarətçi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentUsed.map((t) => (
                          <tr
                            key={t.ticketId}
                            className="border-b border-white/6 last:border-0 text-[#F3ECEA] hover:bg-white/[0.02]"
                          >
                            <td className="py-3 px-4 font-mono text-[#F06A78] tabular-nums">
                              {t.ticketId}
                            </td>
                            <td className="py-3 px-4 font-medium">{t.holderName}</td>
                            <td className="py-3 px-4 text-[#A89C9E]">{t.showtimeLabel}</td>
                            <td className="py-3 px-4 font-mono text-[#4ADE80]">
                              {t.seats.join(', ')}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-[#4ADE80]">
                              {formatAzeTimestamp(t.checkedInAt)}
                            </td>
                            <td className="py-3 px-4 text-[#A89C9E]">{t.checkedInBy || '—'}</td>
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

      {/* Centered Scan Result Popup Overlay */}
      <AnimatePresence>
        {resultPopupOpen && scanResult && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={scanResult.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setResultPopupOpen(false)}
            className="fixed inset-0 z-[70] bg-black/82 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full max-w-lg rounded-2xl p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.9)] space-y-6 ${
                scanResult.verdict === 'approved_entry'
                  ? 'bg-[#071910] border-2 border-[#16A34A] shadow-[0_0_60px_rgba(22,163,74,0.28)]'
                  : 'bg-[#21090C] border-2 border-[#DC2626] shadow-[0_0_60px_rgba(220,38,38,0.28)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setResultPopupOpen(false)}
                aria-label="Nəticəni bağla"
                className="absolute top-4 right-4 w-9 h-9 rounded-xl inline-flex items-center justify-center bg-black/35 text-[#A89C9E] hover:text-[#F3ECEA] hover:bg-black/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {scanResult.verdict === 'approved_entry' ? (
                <>
                  <div className="flex flex-col items-center text-center pt-1 space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-[#16A34A]/20 border border-[#16A34A]/60 flex items-center justify-center">
                      <CheckCircle2 className="w-9 h-9 text-[#4ADE80]" aria-hidden="true" />
                    </div>
                    <p className="font-mono text-[11px] tracking-[0.24em] uppercase text-[#4ADE80]">
                      BURAXILIŞ İCAZƏSİ · TƏSDİQLƏNDİ
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl text-[#F3ECEA]">
                      {scanResult.title}
                    </h2>
                    <p className="text-sm text-[#D1FAE5]/85">{scanResult.message}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 bg-black/35 border border-[#16A34A]/35 rounded-xl p-4 text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">Qonaq</p>
                      <p className="mt-1 text-base font-semibold text-[#F3ECEA]">
                        {scanResult.ticket.holderName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                        Yerlər
                      </p>
                      <p className="mt-1 font-mono text-base font-bold text-[#4ADE80]">
                        {scanResult.ticket.seats.join(', ')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">Seans</p>
                      <p className="mt-1 text-sm text-[#F3ECEA]">{scanResult.ticket.showtimeLabel}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                        Giriş Saatı
                      </p>
                      <p className="mt-1 font-mono text-sm text-[#4ADE80] tabular-nums">
                        {scanResult.checkedInTimeLabel}
                      </p>
                    </div>
                  </div>
                </>
              ) : scanResult.verdict === 'already_used' ? (
                <>
                  <div className="flex flex-col items-center text-center pt-1 space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-[#DC2626]/20 border border-[#DC2626]/60 flex items-center justify-center">
                      <ShieldAlert className="w-9 h-9 text-[#F87171]" aria-hidden="true" />
                    </div>
                    <p className="font-mono text-[11px] tracking-[0.24em] uppercase text-[#FCA5A5]">
                      TƏKRAR İSTİFADƏ BLOKLANDI
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl text-[#F3ECEA]">
                      {scanResult.title}
                    </h2>
                    <p className="text-sm text-[#FECACA]">{scanResult.message}</p>
                  </div>

                  <div className="bg-black/45 border border-[#DC2626]/45 rounded-xl p-4 flex items-center gap-3">
                    <Clock className="w-5 h-5 text-[#FCA5A5] shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-[10px] tracking-[0.2em] uppercase text-[#FCA5A5]">
                        Əvvəl İstifadə Olunduğu Tarix və Saat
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

                  <div className="grid grid-cols-2 gap-4 bg-black/30 rounded-xl p-4 text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                        Bilet Sahibi
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#F3ECEA]">
                        {scanResult.ticket.holderName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#A89C9E]">
                        Yerlər
                      </p>
                      <p className="mt-1 font-mono text-sm text-[#F06A78]">
                        {scanResult.ticket.seats.join(', ')}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center text-center pt-1 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-[#DC2626]/20 border border-[#DC2626]/60 flex items-center justify-center">
                    <ShieldAlert className="w-9 h-9 text-[#F87171]" aria-hidden="true" />
                  </div>
                  <p className="font-mono text-[11px] tracking-[0.24em] uppercase text-[#FCA5A5]">
                    GİRİŞ QADAĞANDIR
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl text-[#F3ECEA]">
                    {scanResult.title}
                  </h2>
                  <p className="text-sm text-[#FECACA]">{scanResult.message}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setResultPopupOpen(false)}
                className={`w-full min-h-[48px] rounded-xl font-mono text-xs font-semibold tracking-[0.22em] uppercase transition-colors cursor-pointer ${
                  scanResult.verdict === 'approved_entry'
                    ? 'bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF]'
                    : 'bg-[#DC2626] hover:bg-[#B91C2E] text-[#FFFFFF]'
                }`}
              >
                {cameraActive ? 'Növbəti Bileti Skan Et' : 'Bağla'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
