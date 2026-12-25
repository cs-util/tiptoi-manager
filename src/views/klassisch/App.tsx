import { mountView } from '@shared';
import { Button } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import FileFinder from '@app/FileFinder/FileFinder.tsx';
import MyTiptois from '@app/FileFinder/MyTiptois.tsx';
import Header from '@app/Header';
import { InstallContextProvider } from '@app/Install/InstallContext.tsx';
import Pen from '@app/Pen/Pen.tsx';

import cn from '@utils/classnames.ts';

import styles from './App.module.css';

enum SCREENS {
  CATALOG = 'catalog',
  MY = 'my',
}

const App = () => {
  const { formatMessage } = useIntl();
  const [activeScreen, setActiveScreen] = React.useState<SCREENS>(SCREENS.CATALOG);

  return (
    <article className={styles.root}>
      <Header className={styles.header} />
      <main className={styles.main}>
        <Pen className={styles.pen} />
        <div className={styles.filefinder}>
          <nav className={styles.nav}>
            {Object.values(SCREENS).map((value) => (
              <Button
                layout="ghost"
                color="black"
                onClick={() => setActiveScreen(value)}
                key={value}
                className={cn(styles.navElement, {
                  [styles.navElementActive]: activeScreen === value,
                })}
              >
                {formatMessage({ id: `app.nav.${value}` })}
              </Button>
            ))}
          </nav>
          {activeScreen === SCREENS.CATALOG && <FileFinder />}
          {activeScreen === SCREENS.MY && <MyTiptois className={styles.mytiptois} />}
        </div>
      </main>
    </article>
  );
};

mountView('klassisch', () => (
  <InstallContextProvider>
    <App />
  </InstallContextProvider>
));
