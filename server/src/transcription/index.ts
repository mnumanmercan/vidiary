import { OpenAITranscriptionProvider } from './openai.js';
import type { TranscriptionProvider } from './TranscriptionProvider.js';

let instance: TranscriptionProvider | null = null;

/** Tekil TranscriptionProvider örneği. */
export function getTranscriber(): TranscriptionProvider {
  if (!instance) instance = new OpenAITranscriptionProvider();
  return instance;
}
