import { openDB } from 'idb';

/**
 * Remembers the picked pen folder across pages and reloads. A database of its
 * own, so the one with the kept files needs no version change (an old tab
 * would block it).
 */
const db = () => openDB('tiptoi-manager-pen', 1, { upgrade: (d) => void d.createObjectStore('folder') });

interface PenFolder {
  handle: FileSystemDirectoryHandle;
  /** The user wants this folder although tiptoi.ico is missing. */
  accepted: boolean;
}

export const loadFolder = async (): Promise<PenFolder | undefined> => (await db()).get('folder', 'pen');
export const saveFolder = async (folder: PenFolder) => (await db()).put('folder', folder, 'pen');
export const forgetFolder = async () => (await db()).delete('folder', 'pen');
