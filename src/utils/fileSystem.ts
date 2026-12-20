/** Asks for the pen folder with write access in the same tap (Chrome shows no later prompt without one). */
export const getDirectoryHandle = (): Promise<FileSystemDirectoryHandle> =>
  (window as any).showDirectoryPicker({ mode: 'readwrite' });

export const getDirectoryEntries = async (
  handle: FileSystemDirectoryHandle
): Promise<Array<FileSystemDirectoryHandle | FileSystemFileHandle>> => {
  const entries = [];
  for await (const entry of handle.values()) {
    entries.push(entry);
  }
  return entries;
};

export const deleteFile = (dirHandle: FileSystemDirectoryHandle, name: string) =>
  dirHandle.removeEntry(name);

/** Reads the first bytes of a picked file. */
export const readStart = async (file: Blob, length: number): Promise<Uint8Array> =>
  new Uint8Array(await file.slice(0, length).arrayBuffer());

/** Reads a picked file in pieces, so a 100 MB file never sits in memory at once. */
export async function* readChunks(file: Blob): AsyncGenerator<Uint8Array> {
  const step = 4 * 1024 * 1024;
  for (let start = 0; start < file.size; start += step) {
    yield new Uint8Array(await file.slice(start, start + step).arrayBuffer());
  }
}
