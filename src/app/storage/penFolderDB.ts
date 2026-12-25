import { openDB } from 'idb';

/**
 * Remembers the picked pen folder across pages and reloads. A database of its
 * own, so the one with the kept files needs no version change (an old tab
 * would block it).
 */
const db = () => openDB('tiptoi-manager-pen', 1, { upgrade: (d) => void d.createObjectStore('folder') });

export const loadFolder = async (): Promise<FileSystemDirectoryHandle | undefined> => (await db()).get('folder', 'pen');
export const saveFolder = async (handle: FileSystemDirectoryHandle) => (await db()).put('folder', handle, 'pen');
export const forgetFolder = async () => (await db()).delete('folder', 'pen');
