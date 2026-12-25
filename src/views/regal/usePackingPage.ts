import React from 'react';

const STATE = { regal: 'packing' };
const isPacking = () => window.history.state?.regal === STATE.regal;

/**
 * Whether the packing screen is open. It is an entry in the browser history:
 * the phone's back gesture leads to the shelf instead of out of the app, and
 * after Android ended the tab during a download the screen is open again.
 */
export const usePackingPage = (locked: boolean) => {
  const [open, setOpen] = React.useState<boolean>(isPacking);
  const lockedRef = React.useRef(locked);
  lockedRef.current = locked;

  React.useEffect(() => {
    const sync = () => {
      // going back while copying would hide the warning not to unplug the pen
      if (lockedRef.current) window.history.pushState(STATE, '');
      else setOpen(isPacking());
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return {
    open,
    show: () => {
      window.history.pushState(STATE, '');
      setOpen(true);
    },
    close: () => (isPacking() ? window.history.back() : setOpen(false)),
  };
};
