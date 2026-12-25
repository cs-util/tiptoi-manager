import React from 'react';

import { useCatalog } from '@app/catalog/CatalogContext.tsx';
import type { Product } from '@app/catalog/types.ts';

import { articleFromBarcode } from '../logic/barcode.ts';

/** The parts of the Barcode Detection API used here; TypeScript has no types for it. */
interface Detector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}
interface DetectorClass {
  new (options: { formats: Array<string> }): Detector;
  getSupportedFormats(): Promise<Array<string>>;
}

/**
 * unknown: support is being checked; unsupported: this browser cannot scan;
 * denied: no camera permission; error: camera missing or in use.
 */
export type ScannerState = 'unknown' | 'unsupported' | 'idle' | 'starting' | 'scanning' | 'denied' | 'error';

/** A read barcode; product is null if the list does not have it. */
export interface ScanResult {
  code: string;
  product: Product | null;
}

const FORMAT = 'ean_13';
const PAUSE_MS = 150;

/**
 * Reads EAN-13 barcodes with the camera. Render <video ref={videoRef} muted
 * playsInline /> while the state is starting or scanning. After the first code
 * the camera stops and `result` is set; start() begins again.
 */
export const useScanner = () => {
  const { products } = useCatalog();
  const [state, setState] = React.useState<ScannerState>('unknown');
  const [code, setCode] = React.useState<string | null>(null);
  const [stream, setStream] = React.useState<MediaStream>(null);
  const [video, videoRef] = React.useState<HTMLVideoElement>(null);
  /** Rises with every start and stop, so a late camera answer can be dropped. */
  const run = React.useRef(0);

  React.useEffect(() => {
    const Class = (window as any).BarcodeDetector as DetectorClass | undefined;
    const formats = Class && navigator.mediaDevices?.getUserMedia ? Class.getSupportedFormats() : Promise.resolve([]);
    formats
      .catch((): Array<string> => [])
      .then((list) => setState((s) => (s !== 'unknown' ? s : list.includes(FORMAT) ? 'idle' : 'unsupported')));
  }, []);

  // whoever replaces or drops the stream turns the camera off
  React.useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  const stop = React.useCallback(() => {
    run.current++;
    setStream(null);
    setState((s) => (s === 'starting' || s === 'scanning' ? 'idle' : s));
  }, []);

  /** Call it directly from a tap: the browser asks for the camera. */
  const start = async () => {
    const mine = ++run.current;
    setCode(null);
    setState('starting');
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (run.current !== mine) return camera.getTracks().forEach((t) => t.stop());
      setStream(camera);
    } catch (e) {
      if (run.current === mine) setState((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'error');
    }
  };

  React.useEffect(() => {
    if (!stream || !video) return;
    const mine = run.current;
    const alive = () => run.current === mine;
    const detector: Detector = new (window as any).BarcodeDetector({ formats: [FORMAT] });
    video.srcObject = stream;
    video
      .play()
      .then(async () => {
        if (alive()) setState('scanning');
        while (alive()) {
          // a frame that cannot be read is no reason to stop
          const found = await detector.detect(video).catch((): Array<{ rawValue: string }> => []);
          if (alive() && found[0]) {
            navigator.vibrate?.(60);
            setCode(found[0].rawValue);
            stop();
          }
          await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
        }
      })
      .catch(() => {
        if (!alive()) return;
        stop();
        setState('error');
      });
  }, [stream, video, stop]);

  // leaving the page or the app releases the camera
  React.useEffect(() => {
    const hide = () => document.hidden && stop();
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      run.current++;
    };
  }, [stop]);

  const result = React.useMemo<ScanResult | null>(() => {
    if (!code) return null;
    const article = articleFromBarcode(code);
    return { code, product: (article && products.find((p) => p.id === article)) || null };
  }, [code, products]);

  return { state, videoRef, start, stop, result, clearResult: () => setCode(null) };
};
