import { cn } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import { Glyph, type GlyphName } from './Pictures.tsx';
import styles from './Screen.module.css';
import { useSystemBack } from './useSystemBack.ts';

const STEPS: Array<GlyphName> = ['download', 'folder', 'pen', 'copy'];

const Steps: React.FC<{ current: number }> = ({ current }) => {
  const { formatMessage } = useIntl();
  const label =
    current < STEPS.length
      ? formatMessage({ id: 'scannen.step' }, { current: current + 1, total: STEPS.length })
      : formatMessage({ id: 'scannen.steps.done' });
  return (
    <div className={styles.steps} role="img" aria-label={label} data-step={current}>
      {STEPS.map((name, i) => (
        <span key={name} className={cn(styles.step, { [styles.past]: i < current, [styles.now]: i === current })}>
          <Glyph name={i < current ? 'check' : name} />
        </span>
      ))}
    </div>
  );
};

interface Props {
  /** go: something to do; wait: the app or the cable is at work; good; stop: something is wrong. */
  tone: 'go' | 'wait' | 'good' | 'stop';
  picture: React.ReactNode;
  title: string;
  text?: React.ReactNode;
  step?: number;
  /** Shows a moving line below the picture. */
  waiting?: boolean;
  /** The phone's back button does nothing here. */
  locked?: boolean;
  onBack?: () => void;
  onClose?: () => void;
  /** Stands in the top right corner instead of the close button. */
  corner?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

/** One screen, one thing: picture, big sentence, one action. Give it a key, so that every screen starts at its top. */
const Screen: React.FC<Props> = (props) => {
  const { tone, picture, title, text, step, waiting, locked, onBack, onClose, corner, actions, children } = props;
  const { formatMessage } = useIntl();
  const root = React.useRef<HTMLElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  useSystemBack(onBack, locked);

  React.useEffect(() => {
    window.scrollTo(0, 0);
    root.current?.parentElement?.scrollTo(0, 0);
    // screen readers continue with the new screen
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main ref={root} className={cn(styles.root, styles[tone])} data-tone={tone}>
      <div className={styles.stage}>
        <div className={styles.bar}>
          {onBack ? (
            <button
              type="button"
              className={styles.round}
              onClick={onBack}
              aria-label={formatMessage({ id: 'scannen.back' })}
            >
              <Glyph name="back" />
            </button>
          ) : (
            <span className={styles.round} />
          )}
          {step !== undefined && <Steps current={step} />}
          {onClose ? (
            <button
              type="button"
              className={styles.round}
              onClick={onClose}
              aria-label={formatMessage({ id: 'scannen.close' })}
            >
              <Glyph name="close" />
            </button>
          ) : (
            corner ?? <span className={styles.round} />
          )}
        </div>
        <div className={styles.picture}>{picture}</div>
        {waiting && <div className={styles.waiting} />}
      </div>
      <div className={styles.body}>
        <h1 ref={heading} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
        {text && <p className={styles.text}>{text}</p>}
        {children}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </main>
  );
};

export default Screen;
