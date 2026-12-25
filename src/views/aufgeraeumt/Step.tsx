import { cn } from '@shared';
import React from 'react';

import Icon from './Icon.tsx';
import styles from './Step.module.css';

/** One step of the way onto the pen; only the active one shows its content. */
const Step: React.FC<{
  number: number;
  title: string;
  active: boolean;
  done: boolean;
  /** Way back into a finished step; context is the spoken label. */
  change?: { label: string; context: string; run: () => void };
  children: React.ReactNode;
}> = ({ number, title, active, done, change, children }) => (
  <li
    className={cn(styles.root, { [styles.active]: active, [styles.done]: done && !active })}
    aria-current={active ? 'step' : undefined}
  >
    <div className={styles.line}>
      <span className={styles.number}>{done && !active ? <Icon name="check" size={16} /> : number}</span>
      <h3 className={styles.title}>{title}</h3>
      {done && !active && change && (
        <button type="button" className={styles.change} onClick={change.run} aria-label={change.context}>
          {change.label}
        </button>
      )}
    </div>
    {active && <div className={styles.content}>{children}</div>}
  </li>
);

export default Step;
