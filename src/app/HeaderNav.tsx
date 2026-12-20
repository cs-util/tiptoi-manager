import { Button, PortalBox } from '@theme';
import React from 'react';

import cn from '@utils/classnames';
import { appTitle } from '@utils/constants';

import styles from './HeaderNav.module.css';

const ORIGINAL = 'https://github.com/nico-martin/tiptoi-manager';
const FORK = 'https://github.com/cs-util/tiptoi-manager';

const link = (href: string, text: string = href) => (
  <a href={href} target="_blank" rel="noreferrer noopener">
    {text}
  </a>
);

/** "Über diese Seite": thanks to the original project and where the files come from. */
const HeaderNav = ({ className = '' }: { className?: string }) => {
  const [open, setOpen] = React.useState<boolean>(false);

  return (
    <nav className={cn(className, styles.root)}>
      <Button className={cn(styles.element)} onClick={() => setOpen(true)} color="black" layout="ghost">
        Über diese Seite
      </Button>
      {open && (
        <PortalBox close={() => setOpen(false)} title="Über diese Seite">
          <div className={styles.content} data-testid="credits">
            <p>
              <b>{appTitle}</b> ist keine Seite von Ravensburger. tiptoi® ist eine eingetragene Marke von Ravensburger.
              Die Audiodateien lädt der Browser direkt von den Servern von Ravensburger.
            </p>
            <h2>Danke</h2>
            <p>
              Diese Seite beruht auf dem Tiptoi Manager von Nico Martin ({link(ORIGINAL)}). Vielen Dank für das
              Originalprojekt.
            </p>
            <h2>Quellcode</h2>
            <p>
              Der Quellcode steht unter der MIT-Lizenz: {link(FORK)} (
              {link(`${FORK}/blob/main/LICENSE`, 'Lizenz')}).
            </p>
            <h2>Daten</h2>
            <p>
              Die Seite hat keinen eigenen Server. Gespeicherte Dateien und Einstellungen bleiben in diesem Browser.
            </p>
            <h2>Schrift</h2>
            <p>
              {link('https://fonts.google.com/specimen/Roboto', 'Roboto')} von Christian Robertson (Google Fonts)
            </p>
          </div>
        </PortalBox>
      )}
    </nav>
  );
};

export default HeaderNav;
