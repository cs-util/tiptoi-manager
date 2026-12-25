import React from 'react';
import { useIntl } from 'react-intl';

import styles from './Sheet.module.css';
import { CloseIcon } from './icons.tsx';

/** A dialog that comes up from the bottom edge, near the thumb. */
const Sheet: React.FC<{ title: string; onClose: () => void; locked?: boolean; children: React.ReactNode }> = ({
  title,
  onClose,
  locked = false,
  children,
}) => {
  const { formatMessage } = useIntl();
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.root}
      aria-label={title}
      onCancel={(e) => locked && e.preventDefault()}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && !locked && onClose()}
    >
      <div className={styles.inner}>
        <header className={styles.header}>
          <h2>{title}</h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            disabled={locked}
            aria-label={formatMessage({ id: 'install.close' })}
          >
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
};

export default Sheet;
