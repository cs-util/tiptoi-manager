import { AboutPage, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import { Action, Quiet } from './Action.tsx';
import { Note } from './Notes.tsx';
import PenBooks from './PenBooks.tsx';
import { CablePicture } from './Pictures.tsx';
import Screen from './Screen.tsx';

interface Props {
  step?: number;
  onBack: () => void;
  onClose?: () => void;
  /** Shown once the pen is there. In the guided way the next step replaces this screen instead. */
  onContinue?: () => void;
  notes?: React.ReactNode;
}

/** Connects the pen: new, remembered, or a folder that may not be a pen. */
const PenScreen: React.FC<Props> = ({ step, onBack, onClose, onContinue, notes }) => {
  const { formatMessage } = useIntl();
  const { penState, penError, pending, connect, reconnect, useAnyway: acceptFolder } = usePen();

  const buttons = {
    none: (
      <Action icon="pen" pending={pending} onClick={connect}>
        {formatMessage({ id: 'directory.picker.connect' })}
      </Action>
    ),
    remembered: (
      <React.Fragment>
        <Action icon="pen" pending={pending} onClick={reconnect}>
          {formatMessage({ id: 'pen.reconnect' })}
        </Action>
        <Quiet icon="folder" disabled={pending} onClick={connect}>
          {formatMessage({ id: 'directory.picker.other' })}
        </Quiet>
      </React.Fragment>
    ),
    unsure: (
      <React.Fragment>
        <Action icon="folder" pending={pending} onClick={connect}>
          {formatMessage({ id: 'directory.picker.other' })}
        </Action>
        <Quiet disabled={pending} onClick={acceptFolder}>
          {formatMessage({ id: 'directory.picker.anyway' })}
        </Quiet>
      </React.Fragment>
    ),
    connected: (
      <React.Fragment>
        <Action onClick={onContinue}>{formatMessage({ id: 'scannen.next' })}</Action>
        <Quiet icon="folder" disabled={pending} onClick={connect}>
          {formatMessage({ id: 'directory.picker.other' })}
        </Quiet>
      </React.Fragment>
    ),
  }[penState];

  return (
    <Screen
      // connecting stays one screen, so that nothing jumps while the browser asks
      key={penState}
      tone={penState === 'connected' ? 'good' : penState === 'unsure' ? 'stop' : 'go'}
      picture={<CablePicture joined={penState === 'connected' || penState === 'remembered'} />}
      title={formatMessage({ id: `scannen.pen.${penState}.title` })}
      text={
        penState === 'unsure'
          ? formatMessage({ id: 'directory.picker.error.dir' })
          : formatMessage({ id: `scannen.pen.${penState}.text` })
      }
      step={step}
      onBack={onBack}
      onClose={onClose}
      actions={buttons}
    >
      {penError && (
        <div role="alert">
          <Note>{formatMessage({ id: `pen.error.${penError}` })}</Note>
        </div>
      )}
      {notes}
      {penState === 'connected' && <PenBooks />}
      {!step && <AboutPage />}
    </Screen>
  );
};

export default PenScreen;
