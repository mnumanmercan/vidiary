/**
 * Transkripsiyon soyutlaması. Varsayılan implementasyon OpenAI Audio API'dir;
 * arayüz sayesinde başka bir sağlayıcıya geçilebilir.
 */
export interface TranscriptionProvider {
  transcribe(audioPath: string, languageHint?: string): Promise<{ text: string; language: string }>;
}
