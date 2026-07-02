import { readFile } from 'node:fs/promises';
import { env } from '../config/env.js';
import type { TranscriptionProvider } from './TranscriptionProvider.js';

/**
 * OpenAI Audio API ile transkripsiyon. Varsayılan model env.TRANSCRIPTION_MODEL
 * (gpt-4o-mini-transcribe). languageHint Türkçe ipucu olarak geçilir.
 */
export class OpenAITranscriptionProvider implements TranscriptionProvider {
  async transcribe(
    audioPath: string,
    languageHint = 'tr',
  ): Promise<{ text: string; language: string }> {
    if (!env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY tanımlı değil — transkripsiyon yapılamıyor.');
    }

    const bytes = await readFile(audioPath);
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'audio/mpeg' }), 'audio.mp3');
    form.append('model', env.TRANSCRIPTION_MODEL);
    form.append('language', languageHint);
    form.append('response_format', 'json');

    const res = await fetch(`${env.OPENAI_BASE_URL}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: form,
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Transkripsiyon isteği başarısız (${res.status}): ${detail.slice(0, 200)}`);
    }

    const data = (await res.json()) as { text?: string };
    return { text: data.text ?? '', language: languageHint };
  }
}
