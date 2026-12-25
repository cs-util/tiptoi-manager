import type { Product, useScanner } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import { Action, Quiet } from './Action.tsx';
import BookCover from './BookCover.tsx';
import styles from './Camera.module.css';
import { CameraPicture, Glyph, LostBookPicture } from './Pictures.tsx';
import Screen from './Screen.tsx';
import { useSystemBack } from './useSystemBack.ts';

const HELP_AFTER_MS = 12000;

interface FinderProps {
  scanner: ReturnType<typeof useScanner>;
  onBack: () => void;
  onSearch: () => void;
}

const Finder: React.FC<FinderProps> = ({ scanner, onBack, onSearch }) => {
  const { formatMessage } = useIntl();
  const [slow, setSlow] = React.useState<boolean>(false);
  const scanning = scanner.state === 'scanning';
  useSystemBack(onBack);

  React.useEffect(() => {
    if (!scanning) return;
    const timer = setTimeout(() => setSlow(true), HELP_AFTER_MS);
    return () => clearTimeout(timer);
  }, [scanning]);

  return (
    <main className={styles.root} data-testid="finder">
      <video ref={scanner.videoRef} className={styles.video} muted playsInline />
      <div className={styles.frame}>{scanning && <span className={styles.beam} />}</div>
      <p className={styles.hint} role="status">
        {formatMessage({ id: `scannen.camera.${!scanning ? 'starting' : slow ? 'slow' : 'hint'}` })}
      </p>
      <div className={styles.buttons}>
        <button type="button" onClick={onBack}>
          <Glyph name="close" />
          {formatMessage({ id: 'install.cancel' })}
        </button>
        <button type="button" onClick={onSearch}>
          <Glyph name="search" />
          {formatMessage({ id: 'scannen.start.search' })}
        </button>
      </div>
    </main>
  );
};

interface Props extends FinderProps {
  onAgain: () => void;
  onChoose: (book: Product) => void;
}

/** Finder, then the book that was found, or why there is none. */
const Camera: React.FC<Props> = ({ scanner, onBack, onSearch, onAgain, onChoose }) => {
  const { formatMessage } = useIntl();
  const { state, result } = scanner;
  const search = (
    <Quiet icon="search" onClick={onSearch}>
      {formatMessage({ id: 'scannen.start.search' })}
    </Quiet>
  );

  if (result?.product) {
    const book = result.product;
    return (
      <Screen
        key="found"
        tone="good"
        picture={<BookCover book={book} />}
        title={formatMessage({ id: 'scannen.found.title' })}
        text={<strong>{book.name}</strong>}
        onBack={onBack}
        actions={
          <React.Fragment>
            <Action icon="check" onClick={() => onChoose(book)}>
              {formatMessage({ id: 'scannen.found.yes' })}
            </Action>
            <Quiet icon="scan" onClick={onAgain}>
              {formatMessage({ id: 'scannen.found.no' })}
            </Quiet>
          </React.Fragment>
        }
      />
    );
  }

  if (result) {
    return (
      <Screen
        key="unknown"
        tone="stop"
        picture={<LostBookPicture />}
        title={formatMessage({ id: 'scannen.unknown.title' })}
        text={formatMessage({ id: 'scannen.unknown.text' })}
        onBack={onBack}
        actions={
          <React.Fragment>
            <Action icon="search" onClick={onSearch}>
              {formatMessage({ id: 'scannen.unknown.search' })}
            </Action>
            <Quiet icon="scan" onClick={onAgain}>
              {formatMessage({ id: 'scannen.again' })}
            </Quiet>
          </React.Fragment>
        }
      >
        <p className={styles.aside}>{formatMessage({ id: 'scannen.unknown.note' })}</p>
      </Screen>
    );
  }

  if (state === 'starting' || state === 'scanning')
    return <Finder scanner={scanner} onBack={onBack} onSearch={onSearch} />;

  // idle: the camera was released because the app went to the background
  const reason = state === 'denied' || state === 'error' ? state : 'paused';
  return (
    <Screen
      key={reason}
      tone={reason === 'paused' ? 'wait' : 'stop'}
      picture={<CameraPicture />}
      title={formatMessage({ id: `scannen.camera.${reason}.title` })}
      text={formatMessage({ id: `scannen.camera.${reason}.text` })}
      onBack={onBack}
      actions={
        <React.Fragment>
          <Action icon="scan" onClick={onAgain}>
            {formatMessage({ id: 'scannen.again' })}
          </Action>
          {search}
        </React.Fragment>
      }
    />
  );
};

export default Camera;
