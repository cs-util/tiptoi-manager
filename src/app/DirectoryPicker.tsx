import { Button, ButtonGroup, Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import { useDirHandle } from '@app/FilesContext';

import { getDirectoryEntries, getDirectoryHandle } from '@utils/fileSystem';

import styles from './DirectoryPicker.module.css';

/**
 * "Connect pen": picks the folder with write access in one tap. A folder without
 * tiptoi.ico gets a warning, and the user may still use it.
 */
const DirectoryPicker: React.FC = () => {
  const [, setDirHandle] = useDirHandle();
  const { formatMessage } = useIntl();
  const [pending, setPending] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string>('');
  const [unsure, setUnsure] = React.useState<FileSystemDirectoryHandle>(null);

  const pick = async () => {
    setError('');
    setUnsure(null);
    setPending(true);
    try {
      const handle = await getDirectoryHandle();
      const entries = await getDirectoryEntries(handle);
      const hasIco = entries.some(
        (entry) => entry.kind === 'file' && entry.name.toLowerCase() === 'tiptoi.ico'
      );
      hasIco ? setDirHandle(handle) : setUnsure(handle);
    } catch (e) {
      setError(
        (e as DOMException)?.name === 'AbortError'
          ? formatMessage({ id: 'directory.picker.cancelled' })
          : formatMessage({ id: '_error' })
      );
      console.error(e);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={styles.root} data-testid="directory-picker">
      {error && (
        <Notification type="error" className={styles.error}>
          {error}
        </Notification>
      )}
      {unsure ? (
        <React.Fragment>
          <Notification type="error" className={styles.error}>
            {formatMessage({ id: 'directory.picker.error.dir' })}
          </Notification>
          <ButtonGroup align="center">
            <Button id="pen-anyway" onClick={() => setDirHandle(unsure)}>
              {formatMessage({ id: 'directory.picker.anyway' })}
            </Button>
            <Button layout="ghost" color="black" onClick={pick} disabled={pending}>
              {formatMessage({ id: 'directory.picker.other' })}
            </Button>
          </ButtonGroup>
        </React.Fragment>
      ) : (
        <Button id="pen-connect" icon="pen" onClick={pick} disabled={pending}>
          {formatMessage({ id: 'directory.picker.connect' })}
        </Button>
      )}
    </div>
  );
};

export default DirectoryPicker;
