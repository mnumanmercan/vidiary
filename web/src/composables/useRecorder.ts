import { computed, onUnmounted, ref } from 'vue';
import { MAX_DURATION_SEC } from '../lib/constants';

export type RecorderStatus = 'idle' | 'recording' | 'paused' | 'recorded' | 'error';

/** Tarayıcıya göre uygun konteyner/codec; ilk desteklenen seçilir. */
const MIME_CANDIDATES = [
  'video/mp4;codecs=h264,aac',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return '';
}

/**
 * Tek bir günlük kaydını yöneten composable. Ürün kuralları burada zorlanır:
 * - 3 dakika (MAX_DURATION_SEC) dolunca otomatik durur.
 * - Yalnızca bir kez duraklatılabilir; duraklatınca süre sayacı DONAR.
 * - Yeniden çekim yok: stop sonrası tek çıktı blob'tur.
 */
export function useRecorder() {
  const status = ref<RecorderStatus>('idle');
  const errorMessage = ref<string | null>(null);
  const elapsedSec = ref(0);
  const pauseUsed = ref(false);
  const recordedBlob = ref<Blob | null>(null);
  const recordedUrl = ref<string | null>(null);
  const mimeType = ref('');

  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let ticker: number | null = null;
  let accumulatedMs = 0;
  let segmentStart = 0;

  const remainingSec = computed(() =>
    Math.max(0, MAX_DURATION_SEC - Math.floor(elapsedSec.value)),
  );
  const progressPct = computed(() =>
    Math.min(100, (elapsedSec.value / MAX_DURATION_SEC) * 100),
  );
  const canPause = computed(() => status.value === 'recording' && !pauseUsed.value);

  function stopTicker(): void {
    if (ticker !== null) {
      window.clearInterval(ticker);
      ticker = null;
    }
  }

  function startTicker(): void {
    stopTicker();
    segmentStart = performance.now();
    ticker = window.setInterval(() => {
      const activeMs = accumulatedMs + (performance.now() - segmentStart);
      elapsedSec.value = activeMs / 1000;
      if (elapsedSec.value >= MAX_DURATION_SEC) stop();
    }, 200);
  }

  async function initCamera(videoEl: HTMLVideoElement): Promise<void> {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      videoEl.srcObject = stream;
      videoEl.muted = true;
      await videoEl.play().catch(() => undefined);
      status.value = 'idle';
      errorMessage.value = null;
    } catch (err) {
      status.value = 'error';
      errorMessage.value =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Kamera/mikrofon izni reddedildi. Tarayıcı ayarlarından izin verip tekrar dene.'
          : 'Kamera/mikrofona erişilemedi. Cihazını kontrol edip tekrar dene.';
    }
  }

  function start(): void {
    if (!stream || status.value !== 'idle') return;
    chunks = [];
    accumulatedMs = 0;
    elapsedSec.value = 0;
    pauseUsed.value = false;
    mimeType.value = pickMimeType();
    recorder = mimeType.value
      ? new MediaRecorder(stream, { mimeType: mimeType.value })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      const type = mimeType.value || chunks[0]?.type || 'video/webm';
      const blob = new Blob(chunks, { type });
      recordedBlob.value = blob;
      recordedUrl.value = URL.createObjectURL(blob);
      mimeType.value = type;
      status.value = 'recorded';
      stream?.getTracks().forEach((track) => track.stop()); // gizlilik: kamerayı kapat
    };

    recorder.start();
    status.value = 'recording';
    startTicker();
  }

  function pause(): void {
    if (!recorder || !canPause.value) return;
    recorder.pause();
    accumulatedMs += performance.now() - segmentStart;
    stopTicker();
    pauseUsed.value = true;
    status.value = 'paused';
  }

  function resume(): void {
    if (!recorder || status.value !== 'paused') return;
    recorder.resume();
    status.value = 'recording';
    startTicker();
  }

  function stop(): void {
    if (!recorder) return;
    if (status.value === 'recording') {
      accumulatedMs += performance.now() - segmentStart;
    }
    stopTicker();
    elapsedSec.value = accumulatedMs / 1000;
    if (recorder.state !== 'inactive') recorder.stop();
  }

  /** Daha önce IndexedDB'ye tamponlanmış bugünün kaydını önizleme durumunda yükler. */
  function loadExisting(blob: Blob, durationSec: number, paused: boolean, type: string): void {
    recordedBlob.value = blob;
    recordedUrl.value = URL.createObjectURL(blob);
    elapsedSec.value = durationSec;
    pauseUsed.value = paused;
    mimeType.value = type;
    status.value = 'recorded';
    stream?.getTracks().forEach((track) => track.stop());
  }

  function dispose(): void {
    stopTicker();
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (recordedUrl.value) URL.revokeObjectURL(recordedUrl.value);
  }

  onUnmounted(dispose);

  return {
    status,
    errorMessage,
    elapsedSec,
    remainingSec,
    progressPct,
    pauseUsed,
    canPause,
    recordedBlob,
    recordedUrl,
    mimeType,
    initCamera,
    start,
    pause,
    resume,
    stop,
    loadExisting,
  };
}
