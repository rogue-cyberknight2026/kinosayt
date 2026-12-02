/// <reference types="node" />
import { GenerateContentResponse, GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export class ChatApiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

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

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ChatApiError(
      500,
      'Gemini API açarı təyin edilməyib. Settings > Secrets bölməsində GEMINI_API_KEY əlavə edin.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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

export function mapGeminiError(err: unknown): ChatApiError {
  if (err instanceof ChatApiError) return err;

  const status = getErrorStatusCode(err);
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const upper = rawMessage.toUpperCase();

  if (
    status === 403 ||
    status === 401 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID')
  ) {
    return new ChatApiError(
      status === 401 ? 401 : 403,
      'Gemini API açarı etibarsızdır və ya icazəsi yoxdur. Settings > Secrets bölməsindən API açarını yoxlayın.',
    );
  }

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED')) {
    return new ChatApiError(
      429,
      'Sorğu limiti dolub (429). Zəhmət olmasa bir neçə saniyə sonra yenidən cəhd edin.',
    );
  }

  if (status === 404 || upper.includes('NOT_FOUND')) {
    return new ChatApiError(
      404,
      'Seçilmiş Gemini modeli tapılmadı. Zəhmət olmasa biraz sonra yenidən yoxlayın.',
    );
  }

  return new ChatApiError(
    status >= 400 && status < 600 ? status : 500,
    'Söhbət cavabı alınarkən server xətası baş verdi. Zəhmət olmasa yenidən cəhd edin.',
  );
}

function prepareChatSession(rawMessages: unknown, modelName: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen') {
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

  let priorTurns = normalized.slice(0, -1).slice(-12);
  while (priorTurns.length > 0 && priorTurns[0].role !== 'user') {
    priorTurns = priorTurns.slice(1);
  }

  const history = priorTurns.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  const ai = getClient();
  const chat = ai.chats.create({
    model: modelName,
    history,
    config: {
      systemInstruction: FILM_CONCIERGE_SYSTEM_INSTRUCTION,
      thinkingConfig: {
        thinkingLevel:
          modelName === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
      },
    },
  });

  return { chat, latestMessage: latestTurn.text };
}

export async function createFilmChatStream(rawMessages: unknown) {
  const models: Array<'gemini-3.1-flash-lite' | 'gemini-4-hydrogen'> = [
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ];

  let lastErr: unknown;
  for (const modelName of models) {
    const { chat, latestMessage } = prepareChatSession(rawMessages, modelName);
    try {
      return await chat.sendMessageStream({ message: latestMessage });
    } catch (err) {
      lastErr = err;
      const status = getErrorStatusCode(err);
      console.error(`[filmChat] ${modelName} error (${status}):`, err);
      if (status !== 503 && status !== 404 && status !== 500) {
        throw mapGeminiError(err);
      }
    }
  }

  throw mapGeminiError(lastErr);
}

export type StreamChunk = GenerateContentResponse;
