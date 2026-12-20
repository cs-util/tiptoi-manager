/**
 * Reader for Ravensburger's list of audio files
 * (https://cdn.ravensburger.de/db/tiptoi2.csv).
 *
 * The file holds two tables: one firmware row with its own header, then the
 * items and a trailer row. Items that are not .gme files are skipped.
 */

const COLUMNS = {
  id: 'Items._id',
  version: 'Items._version',
  url: 'Items._url',
  size: 'Items._fileSize',
};

const TRAILER = '"",,,,Ravensburger';

/** The file name an address points to; the archive encodes some names twice. */
export const fileNameFromUrl = (url) => {
  let name = url.split('/').pop();
  try {
    for (let next; (next = decodeURIComponent(name)) !== name; ) name = next;
  } catch {
    // a literal percent sign: the name is fully decoded
  }
  return name.normalize('NFC');
};

export const parseAudioFiles = (text) => {
  const rows = text
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split(','));
  const start = rows.findIndex((row) => row.includes(COLUMNS.url));
  if (start === -1) throw new Error('CSV: header of the item table not found');
  const header = rows[start];
  const column = (row, key) => row[header.indexOf(COLUMNS[key])];

  // Rows can be cut off unnoticed, even inside the size at the very end.
  if (rows.at(-1).join(',') !== TRAILER)
    throw new Error('CSV: trailer row missing, the list is incomplete');

  const files = new Map();
  for (const row of rows.slice(start + 1)) {
    if (row.length !== header.length)
      throw new Error(`CSV: damaged row "${row.join(',')}"`);
    const url = column(row, 'url');
    if (!/\.gme$/i.test(url)) continue;

    // The name column is not valid UTF-8, the address is.
    const fileName = fileNameFromUrl(url);
    const size = Number(column(row, 'size'));
    if (!Number.isInteger(size) || size <= 0)
      throw new Error(`CSV: no size for "${fileName}"`);
    const file = {
      fileName,
      id: column(row, 'id'),
      url,
      version: column(row, 'version'),
      size,
    };
    const known = files.get(fileName);
    if (!known || Number(known.version) < Number(file.version))
      files.set(fileName, file);
  }
  return [...files.values()];
};
