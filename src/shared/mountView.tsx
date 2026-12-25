import { Notification } from '@theme';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { useIntl } from 'react-intl';

import { FilesContextProvider } from '@app/FilesContext.tsx';
import AboutPage from '@app/HeaderNav.tsx';
import { CatalogContextProvider } from '@app/catalog/CatalogContext.tsx';
import { StorageContextProvider } from '@app/storage/StorageContext.tsx';

import { IntlContextProvider } from '../intl/IntlContext.tsx';
import '../styles.css';
import ViewSwitcher, { type ViewName } from './ViewSwitcher.tsx';
import styles from './mountView.module.css';

/** iPhones, iPads and Firefox cannot write to a folder; say so instead of showing dead buttons. */
const Supported: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { formatMessage } = useIntl();
  return 'showDirectoryPicker' in window ? (
    children
  ) : (
    <div className={styles.unsupported}>
      <Notification type="error">{formatMessage({ id: 'support.warning' })}</Notification>
      <AboutPage />
    </div>
  );
};

// Chrome looks for a new version at a time of its own choosing; ask at every visit
navigator.serviceWorker?.ready.then((registration) => registration.update()).catch(() => {});

/** Starts a view: shared data around it, the switcher above it. */
export const mountView = (view: ViewName, App: React.FC, messages?: Record<string, Record<string, string>>) =>
  ReactDOM.createRoot(document.getElementById('app')).render(
    <IntlContextProvider extra={messages}>
      <StorageContextProvider>
        <CatalogContextProvider>
          <FilesContextProvider>
            <React.Fragment>
              <ViewSwitcher view={view} />
              <div className={styles.view}>
                <Supported>
                  <App />
                </Supported>
              </div>
            </React.Fragment>
          </FilesContextProvider>
        </CatalogContextProvider>
      </StorageContextProvider>
    </IntlContextProvider>
  );
