import { useCatalog, useOnline } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './Screen.module.css';

export const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className={styles.note}>{children}</p>
);

/** Offline, or the book list is the stored copy: one line, not two saying the same. */
const Notes: React.FC = () => {
  const { formatMessage } = useIntl();
  const { warning } = useCatalog();
  const online = useOnline();
  if (!online) return <Note>{formatMessage({ id: 'scannen.offline' })}</Note>;
  return warning ? <Note>{formatMessage({ id: `catalog.warning.${warning}` })}</Note> : null;
};

export default Notes;
