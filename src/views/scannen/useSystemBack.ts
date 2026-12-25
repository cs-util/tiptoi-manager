import React from 'react';

const isOurs = () => Boolean(window.history.state?.scannen);
const push = () => window.history.pushState({ scannen: true }, '');

/**
 * The phone's back button goes one screen back instead of leaving the page.
 * One extra history entry is enough: it is put back every time it is used.
 * Without onBack the button leaves the page, unless the screen is locked.
 */
export const useSystemBack = (onBack: (() => void) | undefined, locked = false) => {
  const latest = React.useRef({ onBack, locked });
  latest.current = { onBack, locked };
  const active = Boolean(onBack) || locked;

  React.useEffect(() => {
    if (active && !isOurs()) push();
  }, [active]);

  React.useEffect(() => {
    const popped = () => {
      if (isOurs()) return;
      const { onBack: back, locked: stay } = latest.current;
      if (!back && !stay) return window.history.back();
      push();
      if (!stay) back();
    };
    window.addEventListener('popstate', popped);
    return () => window.removeEventListener('popstate', popped);
  }, []);
};
