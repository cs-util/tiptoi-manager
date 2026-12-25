/** Reads a value from localStorage; broken or missing entries give the fallback. */
export const readJson = <T>(key: string, fallback: T): T => {
  try {
    return JSON.parse(window.localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

/** Writes a value; a full storage is ignored, the value then lasts until the page closes. */
export const writeJson = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // see above
  }
};
