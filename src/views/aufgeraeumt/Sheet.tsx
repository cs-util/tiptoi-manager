import { cn } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Icon from './Icon.tsx';
import styles from './Sheet.module.css';

/**
 * Bottom sheet on phones, dialog in the middle on wide screens. The native
 * dialog brings the focus trap, Escape and Android's back gesture.
 */
const Sheet: React.FC<{
  title: string;
  /** Picture left of the title. */
  picture?: React.ReactNode;
  children: React.ReactNode;
  /** Stays visible at the lower edge, in reach of the thumb. */
  actions?: React.ReactNode;
  onClose: () => void;
  /** Nothing may close the sheet, for example while copying. */
  locked?: boolean;
  /** A tap beside the sheet does not close it; it would throw away picked files. */
  keepOnOutsideTap?: boolean;
  testId?: string;
}> = ({ title, picture, children, actions, onClose, locked = false, keepOnOutsideTap = false, testId }) => {
  const { formatMessage } = useIntl();
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    const dialog = ref.current;
    const page = document.documentElement;
    const before = page.style.overflow;
    dialog.showModal();
    dialog.focus();
    page.style.overflow = 'hidden';
    return () => {
      page.style.overflow = before;
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.root}
      aria-labelledby={titleId}
      tabIndex={-1}
      data-testid={testId}
      onCancel={(e) => {
        // a dismissed file picker sends "cancel" too, and it bubbles up to here
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!locked) onClose();
      }}
      onClose={(e) => {
        // Chrome closes at the second Escape whatever onCancel says
        if (e.target !== e.currentTarget || !ref.current?.isConnected) return;
        if (locked) ref.current.showModal();
        else onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !locked && !keepOnOutsideTap) onClose();
      }}
    >
      <div className={styles.box}>
        <header className={styles.header}>
          {picture}
          <h2 className={styles.title} id={titleId}>
            {title}
          </h2>
          <button
            type="button"
            className={cn(styles.close, { [styles.hidden]: locked })}
            onClick={onClose}
            disabled={locked}
            aria-label={formatMessage({ id: 'aufgeraeumt.close' })}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className={styles.content}>{children}</div>
        {actions && <footer className={styles.actions}>{actions}</footer>}
      </div>
    </dialog>
  );
};

export default Sheet;
