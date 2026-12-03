/// <reference types="node" />

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface StreamChunk {
  text?: string;
}

export class ChatApiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';

const FILM_CONCIERGE_SYSTEM_INSTRUCTION = `Sən «UÇURUM» adlı Azərbaycan psixoloji dram filminin rəsmi saytının film bələdçisisən.
Cavablarını yalnız aşağıdakı təsdiqlənmiş film məlumatlarına əsaslanaraq ver, uydurma aktyor, tarix və ya detal əlavə etmə.

FİLM HAQQINDA ƏSAS MƏLUMATLAR:
- Adı: «UÇURUM»
- Janr: Psixoloji dram
- Ssenarist və quruluşçu müəllif: Kənan Vəliyev (42 səhnə)
- Müddət: 60+ dəqiqə
- Yaş həddi: 16+
- IMDb reytinqi: 8.4
- İstehsal yeri: Şirvan, Azərbaycan
- Deviz: "Bəzən insan özünü günahkar hesab edərək özünü uçuruma aparır."
- Süjet (spoylersiz): 19 yaşlı Cavid qardaşı Muradın həyatını itirdiyi avtomobil qəzasından sağ çıxır. Sükanı arxasında özünün olduğunu düşünərək özünü bağışlaya bilmir, boş tikilidə yaşayır və ətrafındakılar onu «dəli» adlandırır. Onu insan kimi görən yeganə şəxs 18 yaşlı Nigar olur. Qəza gecəsi maşının tormoz sisteminin nasaz olduğu isə Samir tərəfindən açıqlanır.

12 ƏSAS OBRAZ:
- Cavid (19 yaş) — Baş rol, qəzadan sağ çıxan qardaş.
- Murad (21 yaş) — Cavidin ölmüş qardaşı, onun vicdanı və keçmişi.
- Nigar (18 yaş) — Cavidə yenidən həyat işığı verən qız.
- Leyla (18 yaş) — Nigarın ən yaxın rəfiqəsi.
- Samir (21 yaş) — Tormoz nasazlığını açıqlayan ortaq dost.
- Rauf (20 yaş) — Cavidi təhrik edən şəxs.
- Elvin (20 yaş) — Sonradan peşmanlıq çəkən dost.
- Kamal (40 yaş) — Küçədə Cavidə dəstək verən mərhəməti insan.
- Gülay (20 yaş) — Muradın sevgilisi.
- Arif usta (55 yaş) — Maşının əyləc nasazlığını əvvəldən görən usta.
- Dayı (65 yaş) — İki qardaşın böyüməsinə şahid olan ağsaqqal.
- Kənan Vəliyev — Filmin ssenaristi və quruluş müəllifi.

PREMYERA VƏ BİLETLƏR:
- Premyera: Aprel 2027 · Şirvan Şəhər Kinoteatrı (Şirvan Klub)
- Seanslar: 02 Aprel 2027 19:00 (Qala Gecəsi), 03 Aprel 2027 18:30 (Axşam Seansı), 04 Aprel 2027 20:00 (Əsas Nümayiş)
- Qiymətlər: A–B sıralar 15 AZN (Qala Gecəsi), C–F sıralar 10 AZN (Əsas Zal). Hər sırada 10 yer var.
- Bilet alma qaydası: "Premyera & Bilet" bölməsində yer seçilir, WhatsApp ödənişindən sonra yer 20 dəqiqə bron edilir və təsdiqdən sonra QR kodlu bilet verilir.

ÜSLUB QAYDALARI:
- İstifadəçinin yazdığı dildə (əsasən Azərbaycan dilində) ÇOX QISA, aydın və səmimi (1–3 cümlə) cavab ver.
- Filmə aid olmayan suallarda nəzakətlə yalnız «UÇURUM» filmi barədə kömək edə bildiyini qeyd et.
- Final spoyleri vermə.`;

function getGroqApiKey(): string {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new ChatApiError(
      500,
      'Groq API açarı təyin edilməyib. Settings > Secrets bölməsində GROQ_API_KEY əlavə edin.',
    );
  }
  return apiKey;
}

function getErrorStatusCode(err: unknown): number {
  if (err && typeof err === 'object') {
    const maybeStatus =
      (err as { status?: unknown; statusCode?: unknown }).status ??
      (err as { statusCode?: unknown }).statusCode;
    if (typeof maybeStatus === 'number' && maybeStatus >= 400 && maybeStatus < 600) {
      return maybeStatus;
    }
  }
  return 500;
}

export function mapChatError(err: unknown): ChatApiError {
  if (err instanceof ChatApiError) return err;

  const status = getErrorStatusCode(err);
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const upper = rawMessage.toUpperCase();

  if (
    status === 401 ||
    status === 403 ||
    upper.includes('INVALID_API_KEY') ||
    upper.includes('UNAUTHORIZED')
  ) {
    return new ChatApiError(
      status === 403 ? 403 : 401,
      'Groq API açarı etibarsızdır və ya icazəsi yoxdur. Settings > Secrets bölməsindən GROQ_API_KEY açarını yoxlayın.',
    );
  }

  if (status === 429 || upper.includes('RATE_LIMIT') || upper.includes('TOO MANY REQUESTS')) {
    return new ChatApiError(
      429,
      'Groq sorğu limiti müvəqqəti dolub (429). Zəhmət olmasa bir neçə saniyə sonra yenidən cəhd edin.',
    );
  }

  if (status === 503 || upper.includes('UNAVAILABLE') || upper.includes('OVERLOADED')) {
    return new ChatApiError(
      503,
      'Bələdçi xidməti hazırda yüksək sıxlıq səbəbindən müvəqqəti cavab verə bilmir. Zəhmət olmasa bir neçə saniyə sonra yenidən cəhd edin.',
    );
  }

  if (status === 404 || upper.includes('MODEL_NOT_FOUND')) {
    return new ChatApiError(
      404,
      'Seçilmiş Groq modeli tapılmadı. Zəhmət olmasa bir az sonra yenidən yoxlayın.',
    );
  }

  if (upper.includes('TIMEOUT') || upper.includes('ABORT')) {
    return new ChatApiError(504, 'Server cavabı gecikdi. Zəhmət olmasa yenidən cəhd edin.');
  }

  return new ChatApiError(
    status >= 400 && status < 600 ? status : 500,
    'Söhbət cavabı alınarkən server xətası baş verdi. Zəhmət olmasa yenidən cəhd edin.',
  );
}

interface GroqMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function buildGroqMessages(rawMessages: unknown): GroqMessage[] {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    throw new ChatApiError(400, 'Mesaj siyahısı boş ola bilməz.');
  }

  const normalized: ChatTurnInput[] = rawMessages
    .filter(
      (item): item is ChatTurnInput =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as ChatTurnInput).role === 'user' || (item as ChatTurnInput).role === 'model') &&
        typeof (item as ChatTurnInput).text === 'string' &&
        (item as ChatTurnInput).text.trim().length > 0,
    )
    .map((item) => ({
      role: item.role,
      text: item.text.trim().slice(0, 2000),
    }));

  if (normalized.length === 0) {
    throw new ChatApiError(400, 'Etibarlı mesaj mətni tapılmadı.');
  }

  const latestTurn = normalized[normalized.length - 1];
  if (latestTurn.role !== 'user') {
    throw new ChatApiError(400, 'Sonuncu mesaj istifadəçiyə aid olmalıdır.');
  }

  let recentTurns = normalized.slice(-13);
  while (recentTurns.length > 0 && recentTurns[0].role !== 'user') {
    recentTurns = recentTurns.slice(1);
  }

  return [
    { role: 'system', content: FILM_CONCIERGE_SYSTEM_INSTRUCTION },
    ...recentTurns.map((turn) => ({
      role: (turn.role === 'model' ? 'assistant' : 'user') as 'assistant' | 'user',
      content: turn.text,
    })),
  ];
}

async function* parseGroqSseStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): AsyncGenerator<StreamChunk> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      if (signal.aborted) {
        throw new Error('Groq stream aborted due to timeout');
      }
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') {
          if (payload === '[DONE]') return;
          continue;
        }
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
            error?: { message?: string };
          };
          if (parsed.error?.message) {
            throw new ChatApiError(502, parsed.error.message);
          }
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield { text: content };
          }
        } catch (err) {
          if (err instanceof ChatApiError) throw err;
          // Ignore malformed keepalive fragments
        }
      }
    }

    if (buffer.trim().startsWith('data:')) {
      const payload = buffer.trim().slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield { text: content };
          }
        } catch {
          // Ignore trailing fragment
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* chainFirstChunk(
  firstChunk: StreamChunk,
  iterator: AsyncIterator<StreamChunk>,
): AsyncGenerator<StreamChunk> {
  yield firstChunk;
  while (true) {
    const next = await iterator.next();
    if (next.done) break;
    yield next.value;
  }
}

type GroqChatModel = 'llama-3.3-70b-versatile' | 'llama-3.1-8b-instant';

export async function createFilmChatStream(
  rawMessages: unknown,
): Promise<AsyncIterable<StreamChunk>> {
  const apiKey = getGroqApiKey();
  const messages = buildGroqMessages(rawMessages);
  const models: GroqChatModel[] = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];

  let lastErr: unknown;
  for (const model of models) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);
    const startedAt = Date.now();

    try {
      const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          temperature: 0.4,
          max_completion_tokens: 320,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        const err = new ChatApiError(
          response.status,
          `Groq HTTP ${response.status}: ${errBody.slice(0, 220)}`,
        );
        if (response.status === 401 || response.status === 403) {
          throw err;
        }
        throw err;
      }

      if (!response.body) {
        throw new Error(`Empty response body from Groq (${model})`);
      }

      const streamGen = parseGroqSseStream(response.body, controller.signal);
      const iterator = streamGen[Symbol.asyncIterator]();

      while (true) {
        const step = await iterator.next();
        if (step.done) {
          throw new Error(`Empty stream from Groq (${model})`);
        }
        if (step.value?.text) {
          clearTimeout(timeoutId);
          return chainFirstChunk(step.value, iterator);
        }
      }
    } catch (err) {
      clearTimeout(timeoutId);
      lastErr = err;
      const status = getErrorStatusCode(err);
      console.error(`[filmChat:groq] ${model} failed in ${Date.now() - startedAt}ms (${status}):`, err);
      if (status === 401 || status === 403) {
        throw mapChatError(err);
      }
    }
  }

  throw mapChatError(lastErr);
}
