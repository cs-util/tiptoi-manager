/** The parts of FileSystemDirectoryHandle that copyToPen uses. */
export interface PenDirectory {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{
    getFile(): Promise<{ size: number }>;
    createWritable(): Promise<{
      write(data: Blob): Promise<void>;
      close(): Promise<void>;
      abort(): Promise<void>;
    }>;
  }>;
  removeEntry(name: string): Promise<void>;
}

export type CopyFailure = 'full' | 'gone' | 'denied' | 'verify' | 'other';
export type CopyResult =
  | { ok: true }
  | { ok: false; fileName: string; reason: CopyFailure; cleaned: boolean; message?: string };

class VerifyError extends Error {}

const classify = (e: unknown): CopyFailure => {
  if (e instanceof VerifyError) return 'verify';
  const name = (e as { name?: string })?.name;
  if (name === 'QuotaExceededError') return 'full';
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'InvalidStateError') return 'gone';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  return 'other';
};

/**
 * Writes the files one after another and reads each size back. On a failure it
 * stops, removes the failed file if it was new or came out with the wrong size
 * (an old file being replaced stays, because Chrome only swaps it in on close),
 * and says why.
 */
export const copyToPen = async (
  dir: PenDirectory,
  items: Array<{ fileName: string; blob: Blob }>,
  onStep: (fileName: string) => void = () => {}
): Promise<CopyResult> => {
  for (const { fileName, blob } of items) {
    onStep(fileName);
    let existed = true;
    try {
      await dir.getFileHandle(fileName);
    } catch {
      existed = false;
    }
    let written = false;
    try {
      const handle = await dir.getFileHandle(fileName, { create: true });
      const writable = await handle.createWritable();
      try {
        await writable.write(blob);
      } catch (e) {
        await writable.abort().catch(() => {});
        throw e;
      }
      await writable.close();
      written = true;
      const size = (await handle.getFile()).size;
      if (size !== blob.size) throw new VerifyError(`${size} instead of ${blob.size} bytes`);
    } catch (e) {
      let cleaned = true;
      if (written || !existed) {
        cleaned = await dir.removeEntry(fileName).then(
          () => true,
          () => false
        );
      }
      const reason = classify(e);
      const message = reason === 'other' ? String((e as Error)?.message ?? e) : undefined;
      return { ok: false, fileName, reason, cleaned, ...(message ? { message } : {}) };
    }
  }
  return { ok: true };
};
