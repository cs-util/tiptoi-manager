import { AboutPage, CATALOG_STATE, type Product, useCatalog, useInstall, usePen, useSelection } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './App.module.css';
import Copying from './Copying.tsx';
import Packing from './Packing.tsx';
import PenShelf from './PenShelf.tsx';
import Result from './Result.tsx';
import StackBar from './StackBar.tsx';
import Wall, { type TileState } from './Wall.tsx';
import { isComplete } from './model.ts';
import { usePackingPage } from './usePackingPage.ts';

const NOTE_MS = 3500;

const App: React.FC = () => {
  const { formatMessage } = useIntl();
  const { dirHandle, busy } = usePen();
  const { state: catalogState } = useCatalog();
  const { selected, isSelected, toggle } = useSelection('regal');
  /** The books of the running or last copy: finished ones leave the stack, but the result still names them. */
  const [batch, setBatch] = React.useState<Array<Product> | null>(null);
  const books = batch ?? selected;
  // here and not in the packing screen: picked files stay when another book is fetched from the shelf
  const install = useInstall(books);
  const { phase } = install;
  const page = usePackingPage(busy);
  const packing = page.open && books.length > 0;
  const [note, setNote] = React.useState<{ text: string } | null>(null);
  const root = React.useRef<HTMLElement>(null);
  const picker = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  // the page scrolls on phones, the frame around the view on wide screens
  const position = React.useRef({ page: 0, frame: 0 });
  React.useLayoutEffect(() => {
    const frame = root.current.parentElement;
    window.scrollTo(0, packing ? 0 : position.current.page);
    frame.scrollTop = packing ? 0 : position.current.frame;
  }, [packing, phase.kind]);

  const endBatch = () => {
    install.reset();
    setBatch(null);
  };

  // back on the shelf, also with the phone's back gesture
  React.useEffect(() => {
    if (!page.open && batch) endBatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.open]);

  React.useEffect(() => {
    if (page.open && catalogState === CATALOG_STATE.SUCCESS && !books.length) page.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.open, catalogState, books.length]);

  React.useEffect(() => {
    if (phase.kind !== 'done' && phase.kind !== 'failed') return;
    selected.filter((b) => isComplete(b, install.files, phase.copied)).forEach(toggle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // a stack from an earlier visit can hold books that got onto the pen another way
  React.useEffect(() => {
    if (page.open || batch || !dirHandle) return;
    const there = selected.filter((b) => isComplete(b, install.files));
    if (!there.length) return;
    there.forEach(toggle);
    setNote({ text: formatMessage({ id: 'regal.note.there' }, { n: there.length }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.open, batch, dirHandle, install.files.map((f) => f.onPen).join()]);

  const say = (id: string, product: Product) => setNote({ text: formatMessage({ id }, { name: product.name }) });
  const tap = (product: Product, state: TileState) => {
    if (isSelected(product)) say('regal.note.out', product);
    else if (state === 'installed' || state === 'unavailable') return say(`regal.note.${state}`, product);
    else say('regal.note.in', product);
    toggle(product);
  };

  const copy = (onlyReady: boolean) => {
    setBatch(books);
    install.copy(onlyReady);
  };

  const screen = () => {
    if (phase.kind === 'copying') return <Copying phase={phase} books={books} install={install} />;
    if (phase.kind === 'done' || phase.kind === 'failed')
      return (
        <Result
          phase={phase}
          books={books}
          install={install}
          onRetry={() =>
            install.readyFiles.length ? copy(install.readyFiles.length < install.needed.length) : endBatch()
          }
          onPick={() => picker.current.click()}
          onRest={endBatch}
          onBack={page.close}
          // otherwise the next try would copy it again
          onDeleted={(book) => setBatch((b) => b?.filter((other) => other.id !== book.id) ?? null)}
        />
      );
    return (
      <Packing
        books={books}
        install={install}
        onRemove={toggle}
        onBack={page.close}
        onCopy={copy}
        onPick={() => picker.current.click()}
      />
    );
  };

  return (
    <main ref={root} className={styles.root}>
      <h1 className={styles.hidden}>{formatMessage({ id: 'regal.title' })}</h1>
      {/* always mounted: it has to be there when the phone comes back from its file picker */}
      <input
        ref={picker}
        className={styles.hidden}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        disabled={busy}
        data-testid="picker"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (!files.length) return;
          if (phase.kind !== 'select') endBatch();
          install.pick(files);
        }}
      />
      {packing && screen()}
      <div className={styles.shelves} style={packing ? { display: 'none' } : undefined}>
        <PenShelf onUpdate={(book) => !isSelected(book) && tap(book, 'update')} />
        <Wall isStacked={isSelected} onTap={tap} />
        <div className={styles.about}>
          <AboutPage />
        </div>
        <div className={styles.bottom}>
          <p className={styles.note} role="status">
            {note && <span>{note.text}</span>}
          </p>
          {selected.length > 0 && (
            <StackBar
              books={selected}
              install={install}
              onNext={() => {
                position.current = { page: window.scrollY, frame: root.current.parentElement.scrollTop };
                setNote(null);
                page.show();
              }}
            />
          )}
        </div>
      </div>
    </main>
  );
};

export default App;
