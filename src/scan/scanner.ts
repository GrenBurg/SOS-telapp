// Camera + codeherkenning. Eerst de ingebouwde BarcodeDetector (Android Chrome),
// anders zxing-wasm uit de eigen bundel (Windows Chrome/Edge hebben geen BarcodeDetector).
import { prepareZXingModule, readBarcodes, type ReadInputBarcodeFormat } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// NOOIT de standaard-CDN gebruiken: wasm komt uit onze eigen assets.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });

export type CodeFormat = 'qr_code' | 'data_matrix';
const ZX: Record<CodeFormat, ReadInputBarcodeFormat> = { qr_code: 'QRCode', data_matrix: 'DataMatrix' };

export interface ScanResult { text: string; format: CodeFormat; engine: 'native' | 'zxing'; }

declare global {
  // eslint-disable-next-line no-var
  var BarcodeDetector: any;
}

async function nativeDetector(formats: CodeFormat[]) {
  if (typeof globalThis.BarcodeDetector === 'undefined') return null;
  try {
    const supported: string[] = await globalThis.BarcodeDetector.getSupportedFormats();
    if (!formats.every(f => supported.includes(f))) return null;
    return new globalThis.BarcodeDetector({ formats });
  } catch { return null; }
}

export async function startCamera(video: HTMLVideoElement, facing: 'environment' | 'user' = 'environment'): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  await video.play();
  return stream;
}

export function stopCamera(stream?: MediaStream | null) { stream?.getTracks().forEach(t => t.stop()); }

/** Scant doorlopend tot onResult true teruggeeft of stop() wordt aangeroepen. */
export async function scanLoop(video: HTMLVideoElement, formats: CodeFormat[], onResult: (r: ScanResult) => boolean | void, intervalMs = 150) {
  const native = await nativeDetector(formats);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let stopped = false;
  let busy = false;
  const tick = async () => {
    if (stopped) return;
    if (!busy && video.readyState >= 2 && video.videoWidth) {
      busy = true;
      try {
        let res: ScanResult | null = null;
        if (native) {
          const codes = await native.detect(video);
          if (codes[0]) res = { text: codes[0].rawValue, format: codes[0].format, engine: 'native' };
        } else {
          canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const out = await readBarcodes(img, { formats: formats.map(f => ZX[f]), tryHarder: true, maxNumberOfSymbols: 1 });
          const hit = out.find(o => o.isValid);
          if (hit) res = { text: hit.text, format: hit.format === 'QRCode' ? 'qr_code' : 'data_matrix', engine: 'zxing' };
        }
        if (res && onResult(res)) stopped = true;
      } catch (e) { console.warn('scan', e); }
      busy = false;
    }
    if (!stopped) setTimeout(tick, intervalMs);
  };
  tick();
  return { engine: native ? 'native' : 'zxing', stop: () => { stopped = true; } } as const;
}
