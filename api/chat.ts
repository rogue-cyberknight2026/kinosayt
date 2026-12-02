/// <reference types="node" />
import { ChatApiError, createFilmChatStream, mapGeminiError, StreamChunk } from '../server/filmChat.ts';

interface VercelLikeReq {
  method?: string;
  body?: { messages?: unknown } | string;
}

interface VercelLikeRes {
  setHeader: (name: string, value: string) => void;
  flushHeaders?: () => void;
  write: (chunk: string) => void;
  end: () => void;
  status: (code: number) => VercelLikeRes;
  json: (payload: unknown) => void;
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Yalnız POST sorğuları dəstəklənir.' });
    return;
  }

  let headersSentAsStream = false;

  try {
    const parsedBody =
      typeof req.body === 'string'
        ? (JSON.parse(req.body) as { messages?: unknown })
        : (req.body ?? {});

    const stream = await createFilmChatStream(parsedBody.messages);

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
    const mapped = mapGeminiError(err);
    if (headersSentAsStream) {
      res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
      res.end();
    } else {
      const status = err instanceof ChatApiError ? err.statusCode : mapped.statusCode;
      res.status(status).json({ error: mapped.message });
    }
  }
}
