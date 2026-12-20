/** The parts of FileSystemDirectoryHandle that copyToPen uses. */
export interface PenDirectory {
  keys(): AsyncIterable<string>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<PenFileHandle>;
  removeEntry(name: string): Promise<void>;
}

interface PenWritable {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

interface PenFileHandle {
  getFile(): Promise<{ size: number }>;
  createWritable(): Promise<PenWritable>;
}

/** The parts of a Blob that copyToPen reads. */
export interface Source {
  size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export type CopyFailure = 'full' | 'gone' | 'denied' | 'verify' | 'source' | 'cancelled' | 'other';

/**
 * What happened to the file on the pen after a failure:
 * removed: the new or broken file is gone again;
 * remove-failed: it could not be removed (pen unplugged?);
 * existing-kept: an older file of that name was there and was left alone;
 * it may or may not be complete;
 * unverified: the file was written completely, but the read-back did not
 * finish (cancel, pen gone), so it stays unchecked;
 * nothing-written: the copy stopped before anything was written.
 */
export type Cleanup = 'removed' | 'remove-failed' | 'existing-kept' | 'unverified' | 'nothing-written';

export type CopyResult =
  | { ok: true }
  | { ok: false; fileName: string; reason: CopyFailure; cleanup: Cleanup; message?: string };

export interface CopyOptions {
  /** Called before the first piece and after every piece of a file. */
  onStep?: (fileName: string, written: number, total: number) => void;
  /** Aborting it cancels a running or hanging write. */
  signal?: AbortSignal;
  chunkSize?: number;
  /** How long a cleanup step may take before it counts as failed. */
  cleanupMs?: number;
}

class VerifyError extends Error {}
class SourceError extends Error {
  constructor(reason: unknown) {
    super(String((reason as Error)?.message ?? reason));
  }
}
class CancelError extends Error {}

const classify = (e: unknown): CopyFailure => {
  if (e instanceof CancelError) return 'cancelled';
  if (e instanceof SourceError) return 'source';
  if (e instanceof VerifyError) return 'verify';
  const name = (e as { name?: string })?.name;
  if (name === 'QuotaExceededError') return 'full';
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'InvalidStateError') return 'gone';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  return 'other';
};

/** True if `promise` settles successfully within `ms`, else false. */
const within = (promise: Promise<unknown>, ms: number): Promise<boolean> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    promise.then(
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      () => {
        clearTimeout(timer);
        resolve(false);
      }
    );
  });

/** Real names on the pen by lower case; FAT does not tell "A.gme" from "a.gme". */
const namesOnPen = async (dir: PenDirectory): Promise<Map<string, string>> => {
  const names = new Map<string, string>();
  for await (const name of dir.keys()) names.set(name.toLowerCase(), name);
  return names;
};

/**
 * Writes the files one after another in pieces and reads each size back. On a
 * failure or a cancel it stops, removes the failed file if it was new or came
 * out with the wrong size, and says why. An older file being replaced is left
 * alone (Chrome swaps the new one in only on close()), and the result says so.
 * A file that exists in other case is written under its existing name.
 */
export const copyToPen = async (
  dir: PenDirectory,
  items: Array<{ fileName: string; blob: Source }>,
  { onStep = () => {}, signal, chunkSize = 4 * 1024 * 1024, cleanupMs = 5000 }: CopyOptions = {}
): Promise<CopyResult> => {
  let cancel: (e: Error) => void = () => {};
  const cancelled = new Promise<never>((_, reject) => (cancel = reject));
  cancelled.catch(() => {});
  const onAbort = () => cancel(new CancelError('cancelled'));
  if (signal?.aborted) onAbort();
  signal?.addEventListener('abort', onAbort, { once: true });
  /** Waits for a step of the copy, but no longer than until a cancel. */
  const step = <T>(promise: Promise<T>): Promise<T> => Promise.race([promise, cancelled]);

  const fail = (fileName: string, e: unknown, cleanup: Cleanup): CopyResult => {
    const reason = classify(e);
    const message = reason === 'other' ? String((e as Error)?.message ?? e) : '';
    return { ok: false, fileName, reason, cleanup, ...(message ? { message } : {}) };
  };

  try {
    let existing: Map<string, string>;
    try {
      existing = await step(namesOnPen(dir));
    } catch (e) {
      return fail(items[0]?.fileName ?? '', e, 'nothing-written');
    }
    for (const { fileName, blob } of items) {
      const key = fileName.toLowerCase();
      const name = existing.get(key) ?? fileName;
      const existed = existing.has(key);
      let writable: PenWritable | null = null;
      let written = false;
      try {
        onStep(fileName, 0, blob.size);
        const handle = await step(dir.getFileHandle(name, { create: true }));
        writable = await step(handle.createWritable());
        for (let start = 0; start < blob.size; start += chunkSize) {
          const end = Math.min(start + chunkSize, blob.size);
          const piece = await step(
            blob
              .slice(start, end)
              .arrayBuffer()
              .catch((e: unknown): never => {
                throw new SourceError(e);
              })
          );
          await step(writable.write(new Uint8Array(piece)));
          onStep(fileName, end, blob.size);
        }
        await step(writable.close());
        written = true;
        const size = (await step(handle.getFile())).size;
        if (size !== blob.size) throw new VerifyError(`${size} bytes on the pen, expected ${blob.size}`);
        existing.set(key, name);
      } catch (e) {
        if (writable && !written) await within(writable.abort(), cleanupMs);
        let cleanup: Cleanup;
        if (written && !(e instanceof VerifyError)) {
          // close() went through: never delete what is now in place
          cleanup = 'unverified';
        } else if (written || !existed) {
          cleanup = (await within(dir.removeEntry(name), cleanupMs)) ? 'removed' : 'remove-failed';
        } else {
          cleanup = 'existing-kept';
        }
        return fail(fileName, e, cleanup);
      }
    }
    return { ok: true };
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
};
