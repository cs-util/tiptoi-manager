import { Button, Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import DirectoryPicker from '@app/DirectoryPicker.tsx';
import { usePen } from '@app/FilesContext.tsx';
import PenFile from '@app/Pen/PenFile.tsx';

import cn from '@utils/classnames.ts';

import styles from './Pen.module.css';

const Pen: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { files, dirHandle, penError, pending, busy, connect } = usePen();

  const { formatMessage } = useIntl();

  return (
    <div className={cn(className, styles.root)}>
      {dirHandle ? (
        <React.Fragment>
          <h2>{formatMessage({ id: 'pen.title' })}</h2>
          <ul className={styles.list}>
            {files.map((file, i) => (
              <li className={styles.file} key={i}>
                <PenFile file={file} />
              </li>
            ))}
          </ul>
          {penError && <Notification type="error">{formatMessage({ id: `pen.error.${penError}` })}</Notification>}
          <Button
            id="pen-other"
            className={styles.other}
            layout="ghost"
            color="black"
            size="small"
            onClick={connect}
            disabled={pending || busy}
          >
            {formatMessage({ id: 'directory.picker.other' })}
          </Button>
        </React.Fragment>
      ) : (
        <DirectoryPicker />
      )}
    </div>
  );
};

export default Pen;
