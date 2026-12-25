import { type GameFile, type InstallFile, type Product, useInstall, useOnline, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import { Action, Quiet } from './Action.tsx';
import BookCover from './BookCover.tsx';
import styles from './Flow.module.css';
import { Note } from './Notes.tsx';
import PenBooks, { megabytes } from './PenBooks.tsx';
import PenScreen from './PenScreen.tsx';
import { CablePicture, FolderPicture, FullPicture, Glyph, HappyPicture, Ring } from './Pictures.tsx';
import Screen from './Screen.tsx';

/** Long enough to see that the tap did something before the next screen comes. */
const STARTED_MS = 1200;
/** A copy kept in the browser that has not turned up by then counts as unreadable. */
const SAVED_MS = 4000;

const STEP = { download: 0, pick: 1, pen: 2, copy: 3, done: 4 };

/** Where the user went by hand; auto is the first thing that is still to do. */
type Place = { kind: 'auto' } | { kind: 'pick' } | { kind: 'space' } | { kind: 'download'; name: string };
const AUTO: Place = { kind: 'auto' };

interface Props {
  book: Product;
  canScan: boolean;
  onLeave: () => void;
  onNext: () => void;
  /** The copy is complete. */
  onDone: () => void;
}

/** One book onto the pen, one screen at a time. Steps that are not needed never appear. */
const Flow: React.FC<Props> = ({ book, canScan, onLeave, onNext, onDone }) => {
  const { formatMessage } = useIntl();
  const { dirHandle, penState, connect, reconnect } = usePen();
  const online = useOnline();
  const install = useInstall([book]);
  const { files, needed, phase, unmatched } = install;
  const [place, setPlace] = React.useState<Place>(AUTO);
  const [started, setStarted] = React.useState<string | null>(null);
  const [savedLate, setSavedLate] = React.useState<boolean>(false);
  const input = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setSavedLate(true), SAVED_MS);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => setStarted(null), STARTED_MS);
    return () => clearTimeout(timer);
  }, [started]);

  const done = phase.kind === 'done';
  React.useEffect(() => {
    if (done) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const t = (id: string, values?: Record<string, string | number>) => formatMessage({ id: `scannen.${id}` }, values);
  const sizeOf = (file: GameFile) => t('size', { size: megabytes(file.size) });
  const openPicker = () => input.current?.click();

  /** Files with a download link, in the order they are asked for. */
  const loadable = needed.filter((f) => f.downloadable);
  const picked = needed.some((f) => f.origin === 'picked');
  const missing = needed.filter((f) => f.status === 'missing');
  const allUsable = needed.every((f) => f.usable);

  const next = (
    <Action icon={canScan ? 'scan' : 'search'} onClick={onNext}>
      {t(canScan ? 'next.scan' : 'next.search')}
    </Action>
  );
  const goneNotes = files
    .filter((f) => f.status === 'unavailable')
    .map((f) => <Note key={f.file.fileName}>{f.text}</Note>);
  const unusedNote = unmatched.length > 0 && <Note>{t('unused', { names: unmatched.join(', ') })}</Note>;

  const toPick = () => setPlace({ kind: 'pick' });
  const toDownload = (f: InstallFile) => setPlace({ kind: 'download', name: f.file.fileName });
  const backFromPick = () => (loadable.length ? toDownload(loadable[loadable.length - 1]) : onLeave());

  const downloadScreen = (f: InstallFile) => {
    const { file } = f;
    const index = loadable.indexOf(f);
    const running = started === file.fileName;
    const tap = () => {
      install.markTapped(file);
      setStarted(file.fileName);
      const following = loadable[index + 1];
      // asked for by hand: go on in order, not to the first open file
      if (place.kind === 'download') following && !following.tapped ? toDownload(following) : toPick();
    };
    const change = install.state === 'update' || install.state === 'incomplete' ? install.state : null;
    return (
      <Screen
        key={`download-${file.fileName}`}
        tone={online ? 'go' : 'stop'}
        step={STEP.download}
        picture={<BookCover book={book} badge={running ? 'check' : 'download'} />}
        title={
          running
            ? t('download.running')
            : loadable.length > 1
            ? t('download.title.many', { current: index + 1, total: loadable.length })
            : t('download.title')
        }
        text={online ? book.name : t('download.offline')}
        onBack={() => (index > 0 ? toDownload(loadable[index - 1]) : onLeave())}
        onClose={onLeave}
        actions={
          <React.Fragment>
            {online && (
              // stays in place after the tap: a link that is gone may not start its download
              <Action icon={running ? 'check' : 'download'} href={file.url} onClick={tap}>
                {t(running ? 'download.started' : 'download.action', { size: sizeOf(file) })}
              </Action>
            )}
            {f.saved === 'older' && (
              <Quiet
                icon="book"
                onClick={() => {
                  install.useOlder(file);
                  setPlace(AUTO);
                }}
              >
                {formatMessage({ id: 'install.useOlder' })}
              </Quiet>
            )}
            <Quiet icon="folder" onClick={toPick}>
              {t('download.already')}
            </Quiet>
          </React.Fragment>
        }
      >
        {change && !running && <Note>{t(`download.${change}`)}</Note>}
        {index === 0 && goneNotes}
      </Screen>
    );
  };

  const pickScreen = () => (
    <Screen
      key="pick"
      tone={allUsable ? 'good' : 'go'}
      step={STEP.pick}
      picture={<FolderPicture />}
      title={t(allUsable ? 'pick.complete' : missing.length < needed.length ? 'pick.rest' : 'pick.title')}
      text={allUsable ? undefined : t(needed.length > 1 ? 'pick.text.many' : 'pick.text')}
      onBack={backFromPick}
      onClose={onLeave}
      actions={
        allUsable ? (
          <React.Fragment>
            <Action onClick={() => setPlace(AUTO)}>{t('next')}</Action>
            <Quiet icon="folder" onClick={openPicker}>
              {t('pick.other')}
            </Quiet>
          </React.Fragment>
        ) : (
          <React.Fragment>
            <Action icon="folder" onClick={openPicker}>
              {formatMessage({ id: 'install.pick' })}
            </Action>
            {loadable.length > 0 && (
              <Quiet icon="download" onClick={() => toDownload(loadable.find((f) => !f.usable) ?? loadable[0])}>
                {t('pick.again')}
              </Quiet>
            )}
          </React.Fragment>
        )
      }
    >
      <ul className={styles.files}>
        {needed.map((f) => (
          <li key={f.file.fileName} className={f.usable ? styles.ok : undefined} data-state={f.status}>
            <span className={styles.mark}>{f.usable && <Glyph name="check" />}</span>
            <span className={styles.fileName}>{f.file.fileName}</span>
          </li>
        ))}
      </ul>
    </Screen>
  );

  const problemScreen = (f: InstallFile) => {
    const confirm = f.status === 'confirm';
    const reload = f.downloadable && (
      <Quiet icon="download" onClick={() => toDownload(f)}>
        {t('problem.reload')}
      </Quiet>
    );
    return (
      <Screen
        key={`problem-${f.file.fileName}`}
        tone="stop"
        step={STEP.pick}
        picture={<FolderPicture wrong />}
        title={t(confirm ? 'problem.confirm' : 'problem.reject')}
        text={f.text.charAt(0).toUpperCase() + f.text.slice(1)}
        onBack={toPick}
        onClose={onLeave}
        actions={
          confirm || !f.downloadable ? (
            <React.Fragment>
              <Action icon="folder" onClick={openPicker}>
                {t('pick.other')}
              </Action>
              {confirm && (
                <Quiet icon="check" onClick={() => install.setConfirmed(f.file.fileName, true)}>
                  {formatMessage({ id: 'install.check.confirm' })}
                </Quiet>
              )}
              {reload}
            </React.Fragment>
          ) : (
            <React.Fragment>
              <Action icon="download" onClick={() => toDownload(f)}>
                {t('problem.reload')}
              </Action>
              <Quiet icon="folder" onClick={openPicker}>
                {t('pick.other')}
              </Quiet>
            </React.Fragment>
          )
        }
      >
        <p className={styles.fileName}>{f.file.fileName}</p>
      </Screen>
    );
  };

  const failedScreen = () => {
    const reason = phase.kind === 'failed' ? phase.result.reason : 'other';
    const lost = !dirHandle || reason === 'gone' || reason === 'denied';
    const kind = lost ? 'lost' : reason === 'full' || reason === 'source' || reason === 'cancelled' ? reason : 'other';
    const again = {
      lost: (
        <Action
          icon="pen"
          onClick={() => {
            // the browser only asks for the folder directly from this tap
            penState === 'remembered' ? reconnect() : connect();
            install.reset();
            setPlace(AUTO);
          }}
        >
          {t('failed.reconnect')}
        </Action>
      ),
      full: (
        <Action icon="trash" onClick={() => setPlace({ kind: 'space' })}>
          {t('failed.space')}
        </Action>
      ),
      source: (
        <Action icon="folder" onClick={openPicker}>
          {formatMessage({ id: 'install.pick' })}
        </Action>
      ),
      cancelled: (
        <Action icon="copy" onClick={() => install.copy()}>
          {t('failed.retry')}
        </Action>
      ),
      other: (
        <Action icon="copy" onClick={() => install.copy()}>
          {t('failed.retry')}
        </Action>
      ),
    }[kind];
    return (
      <Screen
        key={`failed-${kind}`}
        tone={kind === 'cancelled' ? 'wait' : 'stop'}
        step={STEP.copy}
        picture={
          kind === 'full' ? (
            <FullPicture />
          ) : kind === 'source' ? (
            <FolderPicture wrong />
          ) : (
            <CablePicture joined={!lost} />
          )
        }
        title={t(`failed.${kind}`)}
        text={install.failureText}
        onBack={() => {
          install.reset();
          setPlace(AUTO);
        }}
        onClose={onLeave}
        actions={again}
      >
        {phase.kind === 'failed' && phase.saveFailed && <Note>{formatMessage({ id: 'install.saveFailed' })}</Note>}
      </Screen>
    );
  };

  const screen = () => {
    if (phase.kind === 'copying') {
      const index = needed.findIndex((f) => f.file.fileName === phase.fileName);
      return (
        <Screen
          key="copying"
          tone="wait"
          step={STEP.copy}
          locked
          picture={<Ring percent={phase.totalPercent} />}
          title={t('copying.title')}
          text={
            phase.totalPercent === 100
              ? t('copying.last')
              : needed.length > 1
              ? t('copying.text.many', { current: index + 1, total: needed.length })
              : t('copying.text')
          }
          actions={
            <Quiet icon="close" onClick={install.cancel}>
              {formatMessage({ id: 'install.cancel' })}
            </Quiet>
          }
        >
          <progress className={styles.hidden} max={100} value={phase.totalPercent} aria-label={t('copying.title')} />
        </Screen>
      );
    }

    if (phase.kind === 'done') {
      return (
        <Screen
          key="done"
          tone="good"
          step={STEP.done}
          picture={<HappyPicture />}
          title={t('done.title')}
          text={book.name}
          onClose={onLeave}
          actions={next}
        >
          <ol className={styles.eject}>
            <li>
              <Glyph name="eject" />
              {t('done.eject')}
            </li>
            <li>
              <Glyph name="pen" />
              {t('done.unplug')}
            </li>
          </ol>
          {phase.saveFailed && <Note>{formatMessage({ id: 'install.saveFailed' })}</Note>}
        </Screen>
      );
    }

    if (place.kind === 'space' && dirHandle) {
      return (
        <Screen
          key="space"
          tone="wait"
          step={STEP.copy}
          picture={<FullPicture />}
          title={t('space.title')}
          text={t('space.text')}
          onBack={() => setPlace(AUTO)}
          onClose={onLeave}
          actions={
            <Action
              icon="copy"
              onClick={() => {
                setPlace(AUTO);
                install.copy();
              }}
            >
              {t('failed.retry')}
            </Action>
          }
        >
          <PenBooks except={book} />
        </Screen>
      );
    }

    // cancelled during the last check: the file may be complete after all
    if (phase.kind === 'failed' && needed.length > 0) return failedScreen();

    if (install.unavailable) {
      return (
        <Screen
          key="unavailable"
          tone="stop"
          picture={<BookCover book={book} badge="close" />}
          title={t('unavailable.title')}
          text={formatMessage({ id: 'install.nothingAvailable' })}
          onBack={onLeave}
          actions={next}
        >
          <Note>{book.name}</Note>
        </Screen>
      );
    }

    if (needed.length === 0) {
      return (
        <Screen
          key="onPen"
          tone="good"
          step={STEP.done}
          picture={<BookCover book={book} badge="check" />}
          title={t('onPen.title')}
          text={book.name}
          onBack={onLeave}
          actions={next}
        >
          {goneNotes}
        </Screen>
      );
    }

    const running = loadable.find((f) => f.file.fileName === started);
    if (running) return downloadScreen(running);

    const chosen = place.kind === 'download' && loadable.find((f) => f.file.fileName === place.name);
    if (chosen) return downloadScreen(chosen);

    const reading = (f: InstallFile) =>
      f.status === 'missing' && !savedLate && (f.saved === 'current' || (f.saved && !f.downloadable));
    if (needed.some((f) => f.status === 'checking' || reading(f))) {
      return (
        <Screen
          key="checking"
          tone="wait"
          step={STEP.pick}
          picture={<BookCover book={book} />}
          title={t('checking')}
          onBack={onLeave}
          waiting
        />
      );
    }

    if (place.kind === 'pick') return pickScreen();

    const problem = needed.find((f) => f.status === 'reject' || (f.status === 'confirm' && !f.confirmed));
    if (problem) return problemScreen(problem);

    if (missing.length > 0 && unmatched.length > 0) {
      return (
        <Screen
          key="wrong"
          tone="stop"
          step={STEP.pick}
          picture={<FolderPicture wrong />}
          title={t('wrong.title')}
          text={formatMessage({ id: 'install.unmatched' }, { names: unmatched.join(', ') })}
          onBack={toPick}
          onClose={onLeave}
          actions={
            <Action icon="folder" onClick={openPicker}>
              {t('pick.other')}
            </Action>
          }
        >
          <p className={styles.fileName}>
            {t('wrong.wanted', { names: missing.map((f) => f.file.fileName).join(', ') })}
          </p>
        </Screen>
      );
    }

    if (missing.length > 0) {
      const untapped = missing.find((f) => f.downloadable && !f.tapped);
      return untapped ? downloadScreen(untapped) : pickScreen();
    }

    const back = picked ? toPick : onLeave;
    if (!dirHandle)
      return <PenScreen step={STEP.pen} onBack={back} onClose={onLeave} notes={unusedNote || undefined} />;

    return (
      <Screen
        key="ready"
        tone="go"
        step={STEP.copy}
        picture={<BookCover book={book} badge="pen" />}
        title={t('ready.title')}
        text={picked ? book.name : t('ready.saved')}
        onBack={back}
        onClose={onLeave}
        actions={
          <Action icon="copy" disabled={!install.ready} onClick={() => install.copy()}>
            {t('ready.action')}
          </Action>
        }
      >
        {goneNotes}
        {unusedNote}
      </Screen>
    );
  };

  return (
    <React.Fragment>
      {screen()}
      {/* one input for all screens: its answer is lost if it leaves the page while the picker is open */}
      <input
        ref={input}
        id="scannen-pick"
        className={styles.hidden}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files.length) {
            if (phase.kind === 'failed') install.reset();
            install.pick(e.target.files);
            setPlace(AUTO);
          }
          e.target.value = '';
        }}
      />
    </React.Fragment>
  );
};

export default Flow;
