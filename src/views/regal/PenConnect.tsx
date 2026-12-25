import { cn, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './PenConnect.module.css';
import { PenIcon } from './icons.tsx';
import ui from './ui.module.css';

/** The buttons that fit the pen's state; one is the main button, unless the pen is connected. */
const PenConnect: React.FC<{ quiet?: boolean }> = ({ quiet = false }) => {
  const { formatMessage } = useIntl();
  const { penState, penError, pending, connect, reconnect, useAnyway } = usePen();
  const main = cn(ui.button, { [ui.primary]: !quiet });
  const button = (id: string, text: string, onClick: () => void, className: string, icon = false) => (
    <button type="button" data-testid={id} className={className} onClick={onClick} disabled={pending}>
      {icon && <PenIcon />}
      {formatMessage({ id: text })}
    </button>
  );
  return (
    <div className={styles.root}>
      {penError && (
        <p className={cn(ui.note, ui.bad)} role="alert">
          {formatMessage({ id: `pen.error.${penError}` })}
        </p>
      )}
      {penState === 'unsure' && (
        <p className={cn(ui.note, ui.bad)} role="alert">
          {formatMessage({ id: 'directory.picker.error.dir' })}
        </p>
      )}
      <div className={styles.buttons}>
        {penState === 'connected' ? (
          button('pen-other', 'directory.picker.other', connect, cn(ui.button, ui.quiet))
        ) : penState === 'unsure' ? (
          <React.Fragment>
            {button('pen-connect', 'directory.picker.other', connect, main)}
            {button('pen-anyway', 'directory.picker.anyway', useAnyway, ui.button)}
          </React.Fragment>
        ) : penState === 'remembered' ? (
          <React.Fragment>
            {button('pen-reconnect', 'pen.reconnect', reconnect, main, true)}
            {button('pen-connect', 'directory.picker.other', connect, cn(ui.button, ui.quiet))}
          </React.Fragment>
        ) : (
          button('pen-connect', 'directory.picker.connect', connect, main, true)
        )}
      </div>
    </div>
  );
};

export default PenConnect;
