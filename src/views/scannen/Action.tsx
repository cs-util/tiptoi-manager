import { cn } from '@shared';
import React from 'react';

import styles from './Action.module.css';
import { Glyph, type GlyphName } from './Pictures.tsx';

interface Props {
  icon?: GlyphName;
  disabled?: boolean;
  pending?: boolean;
  huge?: boolean;
  onClick?: () => void;
  /** Renders a link: the only way to start a download. */
  href?: string;
  children: React.ReactNode;
}

const Base: React.FC<Props & { className: string }> = ({
  icon,
  disabled,
  pending,
  huge,
  onClick,
  href,
  className,
  children,
}) => {
  const inner = (
    <React.Fragment>
      {pending ? <span className={styles.spinner} aria-hidden="true" /> : icon && <Glyph name={icon} />}
      <span>{children}</span>
    </React.Fragment>
  );
  const classes = cn(className, { [styles.huge]: huge });
  return href ? (
    <a className={classes} href={href} rel="noopener noreferrer" onClick={onClick}>
      {inner}
    </a>
  ) : (
    <button type="button" className={classes} disabled={disabled || pending} onClick={onClick}>
      {inner}
    </button>
  );
};

/** The one thing to do on a screen. */
export const Action: React.FC<Props> = (props) => <Base {...props} className={styles.action} />;

/** The way out beside it. */
export const Quiet: React.FC<Props> = (props) => <Base {...props} className={styles.quiet} />;
