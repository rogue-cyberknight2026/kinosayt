import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Film, RotateCcw, Send, Sparkles, X } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface FilmChatbotProps {
  hidden?: boolean;
}

const SAMPLE_QUESTIONS = [
  'Film nə haqqındadır?',
  'Filmin müddəti nə qədərdir?',
  'Premyera nə vaxt və haradadır?',
  'Əsas obrazlar və ssenarist kimdir?',
  'Bilet qiymətləri və yer seçimi necədir?',
] as const;

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'model',
  text: 'Salam! Mən «UÇURUM» filminin bələdçisiyəm. Filmin mövzusu, müddəti, 12 obrazı, premyerası və ya bilet rezervasiyası haqqında istədiyiniz sualı verə bilərsiniz.',
};

export function FilmChatbot({ hidden = false }: FilmChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreamingReply, setIsStreamingReply] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(true);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      threadEndRef.current?.scrollIntoView({
        behavior: isStreamingReply ? 'auto' : 'smooth',
        block: 'end',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, messages, isLoading, isStreamingReply, errorText]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const sendMessage = async (rawText: string, skipAppendUser = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    setErrorText(null);
    setLastFailedPrompt(null);

    const nextMessages: ChatMessage[] = skipAppendUser
      ? messages
      : [
          ...messages,
          {
            id: `u-${Date.now()}`,
            role: 'user',
            text: trimmed,
          },
        ];

    if (!skipAppendUser) {
      setMessages(nextMessages);
      setInput('');
      setShowSuggestions(false);
    }

    setIsLoading(true);
    setIsStreamingReply(false);
    const botId = `m-${Date.now()}`;
    let hasInsertedBotMessage = false;

    try {
      const payloadMessages = nextMessages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 25000);

      let res: Response;
      try {
        res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: payloadMessages }),
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Server xətası (${res.status}). Zəhmət olmasa yenidən cəhd edin.`);
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        const appendDelta = (delta: string) => {
          if (!delta) return;
          if (!hasInsertedBotMessage) {
            hasInsertedBotMessage = true;
            setIsStreamingReply(true);
            setMessages((prev) => [...prev, { id: botId, role: 'model', text: delta }]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === botId ? { ...m, text: m.text + delta } : m)),
            );
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const events = sseBuffer.split('\n\n');
          sseBuffer = events.pop() ?? '';

          for (const evt of events) {
            const lines = evt.split('\n');
            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const jsonRaw = line.slice(5).trim();
              if (!jsonRaw) continue;
              const payload = JSON.parse(jsonRaw) as {
                delta?: string;
                done?: boolean;
                error?: string;
              };
              if (payload.error) {
                throw new Error(payload.error);
              }
              if (payload.delta) {
                appendDelta(payload.delta);
              }
            }
          }
        }

          if (sseBuffer.trim()) {
            const lines = sseBuffer.split('\n');
            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const jsonRaw = line.slice(5).trim();
              if (!jsonRaw) continue;
              const payload = JSON.parse(jsonRaw) as {
                delta?: string;
                done?: boolean;
                error?: string;
              };
              if (payload.error) {
                throw new Error(payload.error);
              }
              if (payload.delta) {
                appendDelta(payload.delta);
              }
            }
          }

        if (!hasInsertedBotMessage) {
          throw new Error('Cavab alına bilmədi. Zəhmət olmasa yenidən cəhd edin.');
        }
      } else {
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        const replyText = (data.reply ?? '').trim();
        if (!replyText) {
          throw new Error('Cavab alına bilmədi. Zəhmət olmasa yenidən cəhd edin.');
        }
        setMessages((prev) => [...prev, { id: botId, role: 'model', text: replyText }]);
      }
    } catch (err) {
      if (hasInsertedBotMessage) {
        setMessages((prev) => prev.filter((m) => m.id !== botId));
      }
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Bağlantı xətası baş verdi. Zəhmət olmasa yenidən cəhd edin.';
      setErrorText(msg);
      setLastFailedPrompt(trimmed);
    } finally {
      setIsLoading(false);
      setIsStreamingReply(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleReset = () => {
    if (isLoading) return;
    setMessages([WELCOME_MESSAGE]);
    setErrorText(null);
    setLastFailedPrompt(null);
    setShowSuggestions(true);
    setInput('');
    inputRef.current?.focus();
  };

  if (hidden) return null;

  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label="UÇURUM Film Bələdçisi"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 w-[calc(100vw-2rem)] sm:w-[390px] h-[520px] max-h-[calc(100vh-6.25rem)] bg-[#0A0507]/95 backdrop-blur-xl border border-[#9E1B2B]/45 rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.85),0_0_32px_rgba(158,27,43,0.18)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <header className="px-4 py-3.5 bg-gradient-to-r from-[#16080C] via-[#110609] to-[#0D0608] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#9E1B2B]/20 border border-[#9E1B2B]/50 flex items-center justify-center shrink-0">
                  <Film className="w-4 h-4 text-[#E0485A]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E0485A] animate-pulse shrink-0" />
                    <h2 className="font-mono text-[11px] font-semibold tracking-[0.2em] uppercase text-[#F3ECEA] truncate">
                      UÇURUM · BƏLƏDÇİ
                    </h2>
                  </div>
                  <p className="text-[11px] text-[#A89C9E] truncate">
                    Film, müddət və premyera üzrə sual-cavab
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {hasUserMessages && (
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={isLoading}
                    title="Söhbəti sıfırla"
                    aria-label="Söhbəti sıfırla"
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#A89C9E] hover:text-[#F3ECEA] hover:bg-white/5 transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Çatbotu bağla"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#A89C9E] hover:text-[#F3ECEA] hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Scrollable Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 scroll-smooth">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <span className="font-mono text-[9px] tracking-[0.18em] uppercase text-[#A89C9E]/75 mb-1 px-1">
                      {isUser ? 'Siz' : 'Film Bələdçisi'}
                    </span>
                    <div
                      className={`max-w-[88%] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap rounded-xl ${
                        isUser
                          ? 'bg-[#9E1B2B]/28 border border-[#9E1B2B]/55 text-[#F3ECEA] rounded-tr-sm'
                          : 'bg-[#140B0E] border border-white/10 text-[#E5DADC] rounded-tl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })}

              {/* Typing indicator */}
              {isLoading && !isStreamingReply && (
                <div className="flex flex-col items-start">
                  <span className="font-mono text-[9px] tracking-[0.18em] uppercase text-[#A89C9E]/75 mb-1 px-1">
                    Film Bələdçisi
                  </span>
                  <div className="px-4 py-3 rounded-xl rounded-tl-sm bg-[#140B0E] border border-white/10 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E0485A] animate-bounce [animation-delay:-0.25s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E0485A] animate-bounce [animation-delay:-0.12s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E0485A] animate-bounce" />
                  </div>
                </div>
              )}

              {/* API Error message */}
              {errorText && (
                <div
                  role="alert"
                  className="bg-[#24090D] border border-[#DC2626]/55 rounded-xl px-3.5 py-2.5 text-xs text-[#FECACA] space-y-2"
                >
                  <p>{errorText}</p>
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(lastFailedPrompt, true)}
                      className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#F3ECEA] underline underline-offset-4 hover:text-[#E0485A] cursor-pointer"
                    >
                      Yenidən cəhd et
                    </button>
                  )}
                </div>
              )}

              {/* Sample questions */}
              {showSuggestions && (
                <div className="pt-1 space-y-2">
                  <p className="font-mono text-[9px] tracking-[0.22em] uppercase text-[#A89C9E] flex items-center gap-1.5 px-1">
                    <Sparkles className="w-3 h-3 text-[#E0485A]" />
                    Nümunə suallar
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_QUESTIONS.map((question) => (
                      <button
                        key={question}
                        type="button"
                        disabled={isLoading}
                        onClick={() => void sendMessage(question)}
                        className="text-left text-[12px] leading-snug px-3 py-1.5 rounded-xl bg-[#130A0D] hover:bg-[#9E1B2B]/22 border border-white/12 hover:border-[#9E1B2B]/60 text-[#E6DCDE] hover:text-[#F3ECEA] transition-all duration-200 disabled:opacity-45 cursor-pointer"
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={threadEndRef} />
            </div>

            {/* Input Form */}
            <form
              onSubmit={handleSubmit}
              className="p-3 bg-[#080405] border-t border-white/10 shrink-0 space-y-2"
            >
              {hasUserMessages && !showSuggestions && (
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => setShowSuggestions(true)}
                    className="font-mono text-[9px] tracking-[0.18em] uppercase text-[#A89C9E] hover:text-[#E0485A] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    Nümunə sualları göstər
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Film haqqında sual yazın..."
                  aria-label="Film haqqında sual"
                  disabled={isLoading}
                  className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#140B0E] border border-white/12 focus:border-[#9E1B2B] focus:outline-none text-[13px] text-[#F3ECEA] placeholder:text-[#A89C9E]/65 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isLoading || input.trim().length === 0}
                  aria-label="Göndər"
                  className="h-10 w-10 rounded-xl bg-[#9E1B2B] hover:bg-[#B82336] disabled:bg-[#9E1B2B]/35 text-[#F3ECEA] inline-flex items-center justify-center transition-colors shrink-0 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Logo Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setTimeout(() => inputRef.current?.focus(), 120);
        }}
        title={isOpen ? 'Bağla' : 'UÇURUM · Film Bələdçisi'}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Film bələdçisini bağla' : 'Film bələdçisini aç'}
        className="group relative w-14 h-14 rounded-2xl bg-[#0C0608]/92 backdrop-blur-md border border-[#9E1B2B]/60 hover:border-[#E0485A] text-[#F3ECEA] inline-flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.82),0_0_26px_rgba(158,27,43,0.26)] hover:shadow-[0_14px_38px_rgba(158,27,43,0.45)] hover:scale-[1.04] active:scale-[0.97] transition-all duration-300 cursor-pointer"
      >
        {!isOpen && (
          <span className="absolute -top-1 -right-1 flex h-3 w-3 items-center justify-center">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#E0485A] opacity-60 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E0485A] ring-2 ring-[#060405]" />
          </span>
        )}

        {isOpen ? (
          <X className="w-5 h-5 text-[#E0485A] transition-transform duration-200" />
        ) : (
          <svg
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
            className="w-7 h-7 transition-transform duration-300 group-hover:scale-105"
          >
            {/* Outer cinematic chat crest */}
            <path
              d="M7 10.5C7 8.567 8.567 7 10.5 7H25.5C27.433 7 29 8.567 29 10.5V21.5C29 23.433 27.433 25 25.5 25H16.2L10.8 29.2C10.14 29.71 9.2 29.24 9.2 28.41V25H10.5C8.567 25 7 23.433 7 21.5V10.5Z"
              className="stroke-[#F3ECEA]/90"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Film perforation accent top-left */}
            <rect x="10.2" y="10.2" width="2" height="2" rx="0.5" fill="#E0485A" />
            <rect x="23.8" y="10.2" width="2" height="2" rx="0.5" fill="#E0485A" />
            {/* UÇURUM "U" monogram inside */}
            <path
              d="M14.2 12.2V17.1C14.2 19.25 15.88 20.9 18 20.9C20.12 20.9 21.8 19.25 21.8 17.1V12.2"
              stroke="#E0485A"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>
    </div>
  );
}
