import { CATALOG_STATE, type Product, useCatalog, usePen, useScanner, useSelection } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import { Action, Quiet } from './Action.tsx';
import Camera from './Camera.tsx';
import Flow from './Flow.tsx';
import Notes from './Notes.tsx';
import PenScreen from './PenScreen.tsx';
import { BarcodePicture, CloudPicture, Glyph } from './Pictures.tsx';
import styles from './Screen.module.css';
import Screen from './Screen.tsx';
import Search from './Search.tsx';

type Place = 'start' | 'scan' | 'search' | 'pen';

const App: React.FC = () => {
  const { formatMessage } = useIntl();
  const { state: catalogState, products, errorReason, reload } = useCatalog();
  const { penState } = usePen();
  const scanner = useScanner();
  const { selected, select, clear } = useSelection('scannen');
  const [place, setPlace] = React.useState<Place>('start');
  /** Stays on screen after its copy, but no longer comes back after a reload. */
  const [finished, setFinished] = React.useState<Product | null>(null);
  const book = selected[0] ?? finished;
  const canScan = scanner.state !== 'unsupported';

  const goTo = (next: Place) => {
    scanner.stop();
    scanner.clearResult();
    setFinished(null);
    clear();
    setPlace(next);
  };
  const scan = () => {
    goTo('scan');
    scanner.start();
  };
  const choose = (product: Product) => {
    goTo('start');
    select(product);
  };

  if (!products.length) {
    return catalogState === CATALOG_STATE.ERROR ? (
      <Screen
        key="failed"
        tone="stop"
        picture={<CloudPicture />}
        title={formatMessage({ id: 'scannen.list.failed' })}
        text={formatMessage({ id: `catalog.error.${errorReason ?? 'failed'}` })}
        actions={<Action onClick={reload}>{formatMessage({ id: 'catalog.retry' })}</Action>}
      />
    ) : (
      <Screen
        key="loading"
        tone="wait"
        picture={<CloudPicture />}
        title={formatMessage({ id: 'scannen.list.loading' })}
        waiting
      />
    );
  }

  if (book) {
    return (
      <Flow
        key={book.id}
        book={book}
        canScan={canScan}
        onLeave={() => goTo('start')}
        onNext={canScan ? scan : () => goTo('start')}
        onDone={() => {
          setFinished(book);
          clear();
        }}
      />
    );
  }

  if (place === 'pen') return <PenScreen onBack={() => goTo('start')} onContinue={() => goTo('start')} />;

  if (place === 'scan') {
    return (
      <Camera
        scanner={scanner}
        onBack={() => goTo('start')}
        onSearch={() => goTo('search')}
        onAgain={scan}
        onChoose={choose}
      />
    );
  }

  const penLabel = `scannen.pen.link.${penState === 'connected' ? 'connected' : 'other'}`;
  const penButton = (
    <Quiet icon="pen" onClick={() => setPlace('pen')}>
      {formatMessage({ id: penLabel })}
    </Quiet>
  );

  if (place === 'search' || !canScan) {
    return (
      <Search
        onBack={canScan ? () => goTo('start') : undefined}
        note={canScan ? undefined : formatMessage({ id: 'scannen.unsupported' })}
        onChoose={choose}
        footer={canScan ? undefined : penButton}
      />
    );
  }

  return (
    <Screen
      key="start"
      tone="go"
      picture={<BarcodePicture label={formatMessage({ id: 'scannen.start.picture' })} />}
      title={formatMessage({ id: 'scannen.start.title' })}
      text={formatMessage({ id: 'scannen.start.text' })}
      actions={
        <React.Fragment>
          <Action icon="scan" huge disabled={scanner.state === 'unknown'} onClick={scan}>
            {formatMessage({ id: 'scannen.start.scan' })}
          </Action>
          <Quiet icon="search" onClick={() => goTo('search')}>
            {formatMessage({ id: 'scannen.start.search' })}
          </Quiet>
        </React.Fragment>
      }
      corner={
        <button
          type="button"
          className={styles.pen}
          onClick={() => setPlace('pen')}
          aria-label={formatMessage({ id: penLabel })}
        >
          <Glyph name={penState === 'connected' ? 'check' : 'pen'} />
          {formatMessage({ id: 'scannen.pen.short' })}
        </button>
      }
    >
      <Notes />
    </Screen>
  );
};

export default App;
