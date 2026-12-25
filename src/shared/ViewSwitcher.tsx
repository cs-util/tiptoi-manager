import React from 'react';
import { useIntl } from 'react-intl';

import { usePen } from '@app/FilesContext.tsx';

import cn from '@utils/classnames.ts';

import styles from './ViewSwitcher.module.css';

/** Views and their pages; every page is an input in vite.config.ts. */
const VIEWS = { aufgeraeumt: '', scannen: 'scannen.html', regal: 'regal.html', klassisch: 'klassisch.html' } as const;
export type ViewName = keyof typeof VIEWS;

/** Links to the other views; locked while a copy runs. */
const ViewSwitcher: React.FC<{ view: ViewName }> = ({ view }) => {
  const { formatMessage } = useIntl();
  const { busy } = usePen();
  return (
    <nav className={styles.root} aria-label={formatMessage({ id: 'view.switch' })} data-testid="view-switcher">
      {(Object.keys(VIEWS) as Array<ViewName>).map((name) => (
        <a
          key={name}
          className={cn(styles.link, { [styles.active]: name === view, [styles.locked]: busy })}
          href={import.meta.env.BASE_URL + VIEWS[name]}
          aria-current={name === view ? 'page' : undefined}
          aria-disabled={busy || undefined}
          onClick={(e) => (busy || name === view) && e.preventDefault()}
        >
          {formatMessage({ id: `view.${name}` })}
        </a>
      ))}
    </nav>
  );
};

export default ViewSwitcher;
