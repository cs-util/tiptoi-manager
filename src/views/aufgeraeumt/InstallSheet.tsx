import { type GameFile, type InstallFile, type Product, cn, formatBytes, useInstall, useOnline, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import Icon from './Icon.tsx';
import styles from './InstallSheet.module.css';
import Note from './Note.tsx';
import Sheet from './Sheet.tsx';
import Step from './Step.tsx';
import controls from './controls.module.css';
import { shortName } from './display.ts';
import usePenActions from './usePenActions.tsx';

type StepName = 'download' | 'pick' | 'connect' | 'copy';

/**
 * How long a tapped download link stays as it is. Changing it at once would put
 * the next button under a finger that taps twice, and could swap the address
 * before the browser follows it.
 */
const STARTING_MS = 1300;

const InstallSheet: React.FC<{
  product: Product;
  onClose: () => void;
  onFinished: () => void;
  onOpenPen: () => void;
}> = ({ product, onClose, onFinished, onOpenPen }) => {
  const { formatMessage } = useIntl();
  const online = useOnline();
  const { penState } = usePen();
  const install = useInstall([product]);
  const { files, needed, phase } = install;
  /** An earlier step the user went back to. */
  const [reopened, setReopened] = React.useState<'download' | 'pick' | null>(null);
  const [starting, setStarting] = React.useState<GameFile | null>(null);
  /** Rejected files downloaded again since; their old verdict no longer helps. */
  const [renewed, setRenewed] = React.useState<Array<string>>([]);
  const input = React.useRef<HTMLInputElement>(null);

  const failure = phase.kind === 'failed' ? phase.result.reason : null;
  const penActions = usePenActions({ before: install.reset, hideError: Boolean(failure) });

  const latestFinished = React.useRef(onFinished);
  latestFinished.current = onFinished;
  React.useEffect(() => {
    if (phase.kind === 'done') latestFinished.current();
  }, [phase.kind]);

  React.useEffect(() => {
    if (!starting) return;
    const timer = window.setTimeout(() => {
      setStarting(null);
      setReopened(null);
    }, STARTING_MS);
    return () => window.clearTimeout(timer);
  }, [starting]);

  const connected = penState === 'connected' && failure !== 'denied';
  const many = needed.length > 1;
  const plural = many ? '.plural' : '';
  const toDownload = needed.filter(
    (f) => f.status === 'missing' && f.downloadable && !f.tapped && f.saved !== 'current'
  );
  const allUsable = needed.every((f) => f.usable);
  const fromBrowser = allUsable && needed.every((f) => f.origin === 'saved');

  const step: StepName = starting
    ? 'download'
    : reopened ??
      (toDownload.length ? 'download' : !allUsable || failure === 'source' ? 'pick' : !connected ? 'connect' : 'copy');

  const openPicker = () => input.current.click();
  const tapDownload = (f: InstallFile) => {
    install.markTapped(f.file);
    setStarting(f.file);
    if (f.status === 'reject') setRenewed((r) => [...r, f.file.fileName]);
  };

  const link = (f: InstallFile, className: string, label: string, short = false) => {
    const active = starting === f.file;
    return (
      <a
        className={cn(className, { [controls.waiting]: active })}
        href={f.file.url}
        rel="noopener noreferrer"
        aria-label={
          short ? formatMessage({ id: 'aufgeraeumt.file.download' }, { fileName: f.file.fileName }) : undefined
        }
        data-download={f.file.fileName}
        onClick={(e) => {
          // a double tap must not load the file twice
          if (active) e.preventDefault();
          else tapDownload(f);
        }}
      >
        {active ? <span className={controls.spinner} /> : <Icon name="download" />}
        {!short && (active ? formatMessage({ id: 'aufgeraeumt.action.starting' }) : label)}
      </a>
    );
  };

  /** One line per file, with its own download button in the first step. */
  const fileList = (withDownload: boolean) => (
    <ul className={styles.files}>
      {files.map((f) => {
        const isRenewed = renewed.includes(f.file.fileName);
        const status = isRenewed ? 'missing' : f.status;
        return (
          <li key={f.file.fileName} className={styles.file} data-file={f.file.fileName} data-status={f.status}>
            <div className={styles.fileMain}>
              <span className={styles.fileText}>
                <span className={styles.fileName}>{f.file.fileName}</span>
                <span className={cn(styles.fileStatus, styles[status])}>
                  {isRenewed
                    ? formatMessage({ id: 'aufgeraeumt.file.renewed' })
                    : withDownload && status === 'missing'
                    ? f.tapped
                      ? formatMessage({ id: 'aufgeraeumt.step.download.started' })
                      : formatBytes(f.file.size, 0)
                    : f.text}
                </span>
              </span>
              {(f.usable || f.onPen) && <Icon name="check" className={styles.good} />}
              {withDownload && f.downloadable && !f.onPen && link(f, styles.fileLink, '', true)}
            </div>
            {f.saved === 'older' && f.origin !== 'saved' && !f.onPen && (
              <button type="button" className={controls.secondary} onClick={() => install.useOlder(f.file)}>
                {formatMessage({ id: 'install.useOlder' })}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );

  const unmatched = install.unmatched.length > 0 && (
    <Note bad testId="unmatched">
      {formatMessage({ id: 'install.unmatched' }, { names: install.unmatched.join(', ') })}
    </Note>
  );
  const failed = install.failureText && (
    <Note bad testId="install-failed">
      {install.failureText}
      {phase.kind === 'failed' && phase.saveFailed && ` ${formatMessage({ id: 'install.saveFailed' })}`}
    </Note>
  );
  const button = (id: string, run: () => void, primary = false, testId?: string) => (
    <button
      type="button"
      className={primary ? controls.primary : controls.secondary}
      onClick={run}
      data-testid={testId}
    >
      {formatMessage({ id })}
    </button>
  );
  const next = button('aufgeraeumt.action.next', () => setReopened(null), false, 'next');
  const pickButton = (label: string) => (
    <button type="button" className={controls.primary} onClick={openPicker} data-testid="pick">
      <Icon name="folder" />
      {formatMessage({ id: label })}
    </button>
  );

  const downloadActions = () => {
    const choices = needed.filter((f) => f.downloadable);
    const current =
      needed.find((f) => f.file === starting) ??
      (reopened ? (choices.length === 1 ? choices[0] : undefined) : toDownload[0]);
    return (
      <React.Fragment>
        {current &&
          link(
            current,
            controls.primary,
            reopened
              ? formatMessage({ id: 'aufgeraeumt.action.download.again' })
              : many
              ? formatMessage(
                  { id: 'aufgeraeumt.action.download.nth' },
                  { n: needed.indexOf(current) + 1, count: needed.length }
                )
              : formatMessage({ id: 'aufgeraeumt.action.download' })
          )}
        {reopened ? next : button('aufgeraeumt.action.have', openPicker, false, 'pick')}
      </React.Fragment>
    );
  };

  const pickActions = () => {
    const open = needed.filter((f) => !f.usable);
    if (open.some((f) => f.status === 'checking'))
      return (
        <button type="button" className={controls.primary} disabled>
          <span className={controls.spinner} />
          {formatMessage({ id: 'aufgeraeumt.action.checking' })}
        </button>
      );
    if (open.length && open.every((f) => f.status === 'confirm'))
      return (
        <React.Fragment>
          {button(
            'install.check.confirm',
            () => open.forEach((f) => install.setConfirmed(f.file.fileName, true)),
            true,
            'confirm'
          )}
          {button('aufgeraeumt.action.pick.other', openPicker, false, 'pick')}
        </React.Fragment>
      );
    const rejected = open.some((f) => f.status === 'reject' && !renewed.includes(f.file.fileName));
    return (
      <React.Fragment>
        {pickButton(rejected || reopened ? 'aufgeraeumt.action.pick.other' : `aufgeraeumt.step.pick${plural}`)}
        {reopened
          ? next
          : rejected && button('aufgeraeumt.action.download.again', () => setReopened('download'), false, 'again')}
      </React.Fragment>
    );
  };

  const copyActions = () => {
    const copy = (id: string, primary: boolean) => (
      <button
        type="button"
        className={primary ? controls.primary : controls.secondary}
        disabled={!install.ready}
        onClick={() => install.copy()}
        data-testid="copy"
      >
        {primary && <Icon name="pen" />}
        {formatMessage({ id })}
      </button>
    );
    if (failure !== 'full') return copy(failure ? 'aufgeraeumt.action.retry' : 'install.copy', true);
    return (
      <React.Fragment>
        {button(
          'aufgeraeumt.action.space',
          () => {
            install.reset();
            onOpenPen();
          },
          true,
          'space'
        )}
        {copy('aufgeraeumt.action.retry', false)}
      </React.Fragment>
    );
  };

  const steps = () => (
    <ol className={styles.steps} data-step={step}>
      <Step
        number={1}
        active={step === 'download'}
        done={!toDownload.length}
        title={formatMessage({
          id:
            step === 'download' || toDownload.length
              ? 'aufgeraeumt.step.download'
              : fromBrowser
              ? 'aufgeraeumt.step.download.saved'
              : allUsable || !needed.some((f) => f.tapped)
              ? 'aufgeraeumt.step.download.done'
              : 'aufgeraeumt.step.download.started',
        })}
        change={
          needed.some((f) => f.downloadable)
            ? {
                label: formatMessage({ id: 'aufgeraeumt.step.download.again' }),
                context: formatMessage({ id: 'aufgeraeumt.action.download.again' }),
                run: () => setReopened('download'),
              }
            : undefined
        }
      >
        <p>
          {many
            ? formatMessage({ id: 'aufgeraeumt.step.download.text.plural' }, { count: needed.length })
            : formatMessage({ id: 'aufgeraeumt.step.download.text' }, { size: formatBytes(needed[0].file.size, 0) })}
        </p>
        {!online && <Note>{formatMessage({ id: 'aufgeraeumt.offline' })}</Note>}
        {(files.length > 1 || needed[0].saved === 'older') && fileList(files.length > 1)}
        {unmatched}
      </Step>

      {/* a kept copy needs no picking, so the step would only be noise */}
      {!(fromBrowser && step !== 'pick') && (
        <Step
          number={2}
          active={step === 'pick'}
          done={allUsable}
          title={formatMessage({
            id: `aufgeraeumt.step.pick${allUsable && step !== 'pick' ? '.done' : ''}${plural}`,
          })}
          change={{
            label: formatMessage({ id: 'aufgeraeumt.step.pick.change' }),
            context: formatMessage({ id: 'aufgeraeumt.action.pick.other' }),
            run: () => setReopened('pick'),
          }}
        >
          {/* a problem with a file matters more than the general hint */}
          {!needed.some((f) => f.status === 'reject' || f.status === 'confirm') && (
            <p>{formatMessage({ id: `aufgeraeumt.step.pick.text${plural}` })}</p>
          )}
          {fileList(false)}
          {unmatched}
          {failure === 'source' && failed}
        </Step>
      )}

      <Step
        number={fromBrowser && step !== 'pick' ? 2 : 3}
        active={step === 'connect'}
        done={connected}
        title={formatMessage({ id: `aufgeraeumt.step.connect${connected ? '.done' : ''}` })}
      >
        {failed}
        {penActions.explanation}
      </Step>

      <Step
        number={fromBrowser && step !== 'pick' ? 3 : 4}
        active={step === 'copy'}
        done={false}
        title={formatMessage({ id: 'aufgeraeumt.step.copy' })}
      >
        {failed || <p>{formatMessage({ id: 'aufgeraeumt.step.copy.text' })}</p>}
      </Step>
    </ol>
  );

  const result = (title: string, text: React.ReactNode) => (
    <div className={styles.result} role="status">
      <span className={styles.bigCheck}>
        <Icon name="check" size={44} />
      </span>
      <h3>{title}</h3>
      {text}
    </div>
  );

  const view = (): { body: React.ReactNode; actions: React.ReactNode } => {
    if (phase.kind === 'copying')
      return {
        body: (
          <div className={styles.copying} data-testid="copying">
            <p className={styles.percent}>
              {phase.totalPercent}
              <span> %</span>
            </p>
            <div
              className={styles.track}
              role="progressbar"
              aria-label={formatMessage({ id: 'aufgeraeumt.copying' })}
              aria-valuenow={phase.totalPercent}
            >
              <span style={{ transform: `scaleX(${phase.totalPercent / 100})` }} />
            </div>
            <p className={styles.copyingFile}>{phase.fileName}</p>
            <p className={styles.warning}>
              <Icon name="alert" />
              {formatMessage({ id: 'aufgeraeumt.copying.warning' })}
            </p>
          </div>
        ),
        actions: button('install.cancel', install.cancel, false, 'cancel'),
      };
    if (phase.kind === 'done')
      return {
        body: (
          <div data-testid="done">
            {result(
              formatMessage({ id: 'aufgeraeumt.done' }),
              <React.Fragment>
                <p>{formatMessage({ id: 'aufgeraeumt.done.text' }, { name: shortName(product) })}</p>
                <p className={styles.eject}>{formatMessage({ id: 'aufgeraeumt.pen.eject' })}</p>
              </React.Fragment>
            )}
            {phase.saveFailed && <Note>{formatMessage({ id: 'install.saveFailed' })}</Note>}
          </div>
        ),
        actions: button('aufgeraeumt.action.back', onClose, true, 'back'),
      };
    if (files.length > 0 && files.every((f) => f.onPen || (f.status === 'unavailable' && !install.unavailable)))
      return {
        body: (
          <React.Fragment>
            {result(
              formatMessage({ id: 'aufgeraeumt.onpen' }),
              <p className={styles.eject}>{formatMessage({ id: 'aufgeraeumt.pen.eject' })}</p>
            )}
            {files.some((f) => !f.onPen) && fileList(false)}
          </React.Fragment>
        ),
        actions: (
          <React.Fragment>
            {button('aufgeraeumt.action.back', onClose, true, 'back')}
            {button('aufgeraeumt.pen.title', onOpenPen)}
          </React.Fragment>
        ),
      };
    if (install.unavailable)
      return {
        body: <Note testId="unavailable">{formatMessage({ id: 'install.nothingAvailable' })}</Note>,
        actions: button('aufgeraeumt.action.back', onClose, true, 'back'),
      };
    return {
      body: steps(),
      actions:
        step === 'download'
          ? downloadActions()
          : step === 'pick'
          ? pickActions()
          : step === 'connect'
          ? penActions.buttons
          : copyActions(),
    };
  };

  const { body, actions } = view();

  return (
    <Sheet
      title={shortName(product)}
      picture={<Cover product={product} className={styles.cover} />}
      onClose={onClose}
      locked={phase.kind === 'copying'}
      keepOnOutsideTap={files.some((f) => f.origin === 'picked') && phase.kind !== 'done'}
      testId="install-sheet"
      actions={actions}
    >
      {body}
      {/* one input for all steps: it must stay in the page while the file picker is open */}
      <input
        ref={input}
        id="install-pick"
        className={styles.input}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        disabled={phase.kind === 'copying'}
        onChange={(e) => {
          const picked = Array.from(e.target.files);
          e.target.value = '';
          if (!picked.length) return;
          setReopened(null);
          setRenewed([]);
          install.reset();
          install.pick(picked);
        }}
      />
    </Sheet>
  );
};

export default InstallSheet;
