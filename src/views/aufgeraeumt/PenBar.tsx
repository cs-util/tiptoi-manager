import { cn, useBooksOnPen, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Icon from './Icon.tsx';
import styles from './PenBar.module.css';
import controls from './controls.module.css';

/** Tells at a glance whether the pen is connected, with the one action that fits. */
const PenBar: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const { formatMessage } = useIntl();
  const { penState, penError, pending, connect, reconnect } = usePen();
  const { books } = useBooksOnPen();
  const connected = penState === 'connected';

  const action =
    connected || pending
      ? null
      : penState === 'unsure'
      ? { id: 'aufgeraeumt.pen.check', run: onOpen }
      : penState === 'remembered'
      ? { id: 'aufgeraeumt.pen.reconnect', run: reconnect }
      : { id: 'aufgeraeumt.pen.connect', run: connect };

  return (
    <div
      className={cn(styles.root, {
        [styles.connected]: connected,
        [styles.attention]: penState === 'unsure' || Boolean(penError),
      })}
      data-testid="pen-bar"
      data-state={penState}
    >
      <button type="button" className={styles.status} onClick={onOpen}>
        <span className={styles.symbol}>
          {pending ? <span className={controls.spinner} /> : <Icon name={connected ? 'check' : 'pen'} size={20} />}
        </span>
        <span className={styles.text} role="status">
          <strong>{formatMessage({ id: `aufgeraeumt.pen.${pending ? 'pending' : penState}` })}</strong>
          {connected && !pending && (
            <span className={styles.count}>
              {formatMessage({ id: 'aufgeraeumt.pen.count' }, { count: books.length })}
            </span>
          )}
          {penError && !pending && (
            <span className={styles.error}>{formatMessage({ id: `pen.error.${penError}` })}</span>
          )}
        </span>
        {connected && <Icon name="chevron" size={18} />}
      </button>
      {action && (
        <button type="button" className={styles.action} onClick={action.run} data-testid="pen-action">
          {formatMessage({ id: action.id })}
        </button>
      )}
    </div>
  );
};

export default PenBar;
