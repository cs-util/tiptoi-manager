import { cn, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './PenConnect.module.css';
import { PenIcon } from './icons.tsx';
import ui from './ui.module.css';

/** Connect, reconnect or "this does not look like the pen"; one of them is the main button. */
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
  if (penState === 'connected') return null;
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
        {penState === 'unsure' ? (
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
