import React from 'react';

import styles from './PenDrawing.module.css';

const BODY = 'M30 6H212c38 0 70 14 96 26-26 12-58 26-96 26H30C14 58 5 46 5 32S14 6 30 6z';

/** The pen, lying; with `percent` it fills up from the back to the tip. */
const PenDrawing: React.FC<{ percent?: number; className?: string }> = ({ percent = 100, className = '' }) => {
  const id = React.useId();
  return (
    <svg className={`${styles.root} ${className}`} viewBox="0 0 312 64" aria-hidden="true">
      <clipPath id={id}>
        <rect className={styles.level} width="312" height="64" style={{ transform: `scaleX(${percent / 100})` }} />
      </clipPath>
      <path className={styles.empty} d={BODY} />
      <g clipPath={`url(#${id})`}>
        <path className={styles.full} d={BODY} />
        <path className={styles.tip} d="M252 13c21 5 40 12 56 19-16 7-35 14-56 19z" />
      </g>
      <g className={styles.details}>
        <circle cx="40" cy="24" r="3" />
        <circle cx="52" cy="24" r="3" />
        <circle cx="40" cy="36" r="3" />
        <circle cx="52" cy="36" r="3" />
        <circle cx="64" cy="30" r="3" />
        <circle cx="176" cy="32" r="12" />
        <rect x="112" y="26" width="36" height="12" rx="6" />
      </g>
    </svg>
  );
};

export default PenDrawing;
