import { Button, ButtonGroup, Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import { usePen } from '@app/FilesContext';

import styles from './DirectoryPicker.module.css';

/**
 * "Connect pen": picks the folder with write access in one tap. A folder without
 * tiptoi.ico gets a warning, and the user may still use it.
 */
const DirectoryPicker: React.FC = () => {
  const { penState, penError, pending, connect, reconnect, useAnyway } = usePen();
  const { formatMessage } = useIntl();

  return (
    <div className={styles.root} data-testid="directory-picker">
      {penError && (
        <Notification type="error" className={styles.error}>
          {formatMessage({ id: `pen.error.${penError}` })}
        </Notification>
      )}
      {penState === 'unsure' ? (
        <React.Fragment>
          <Notification type="error" className={styles.error}>
            {formatMessage({ id: 'directory.picker.error.dir' })}
          </Notification>
          <ButtonGroup align="center">
            <Button id="pen-anyway" onClick={useAnyway} disabled={pending}>
              {formatMessage({ id: 'directory.picker.anyway' })}
            </Button>
            <Button layout="ghost" color="black" onClick={connect} disabled={pending}>
              {formatMessage({ id: 'directory.picker.other' })}
            </Button>
          </ButtonGroup>
        </React.Fragment>
      ) : penState === 'remembered' ? (
        <ButtonGroup align="center">
          <Button id="pen-reconnect" icon="pen" onClick={reconnect} disabled={pending}>
            {formatMessage({ id: 'pen.reconnect' })}
          </Button>
          <Button id="pen-connect" layout="ghost" color="black" onClick={connect} disabled={pending}>
            {formatMessage({ id: 'directory.picker.other' })}
          </Button>
        </ButtonGroup>
      ) : (
        <Button id="pen-connect" icon="pen" onClick={connect} disabled={pending}>
          {formatMessage({ id: 'directory.picker.connect' })}
        </Button>
      )}
    </div>
  );
};

export default DirectoryPicker;
