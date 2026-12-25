import { usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Icon from './Icon.tsx';
import Note from './Note.tsx';
import controls from './controls.module.css';

/**
 * Text and buttons for a pen that is not connected, the same in both sheets.
 * `before` runs at the start of every tap; `hideError` when the sheet already
 * shows a reason of its own.
 */
const usePenActions = ({ before, hideError = false }: { before?: () => void; hideError?: boolean } = {}) => {
  const { formatMessage } = useIntl();
  const { penState, penError, pending, connect, reconnect, useAnyway } = usePen();

  const button = (id: string, run: () => Promise<void>, primary: boolean, testId: string) => (
    <button
      type="button"
      className={primary ? controls.primary : controls.secondary}
      disabled={pending}
      data-testid={testId}
      onClick={() => {
        before?.();
        run();
      }}
    >
      {primary && (pending ? <span className={controls.spinner} /> : <Icon name="pen" />)}
      {formatMessage({ id })}
    </button>
  );

  return {
    explanation: (
      <React.Fragment>
        {penError && !hideError && <Note bad>{formatMessage({ id: `pen.error.${penError}` })}</Note>}
        {penState === 'unsure' ? (
          <Note testId="pen-unsure">{formatMessage({ id: 'directory.picker.error.dir' })}</Note>
        ) : (
          <p>
            {formatMessage({
              id: penState === 'remembered' ? 'aufgeraeumt.pen.how.remembered' : 'aufgeraeumt.pen.how',
            })}
          </p>
        )}
      </React.Fragment>
    ),
    buttons:
      penState === 'unsure' ? (
        <React.Fragment>
          {button('directory.picker.other', connect, true, 'pen-connect')}
          {button('directory.picker.anyway', useAnyway, false, 'pen-anyway')}
        </React.Fragment>
      ) : penState === 'remembered' ? (
        <React.Fragment>
          {button('pen.reconnect', reconnect, true, 'pen-reconnect')}
          {button('directory.picker.other', connect, false, 'pen-connect')}
        </React.Fragment>
      ) : (
        button('directory.picker.connect', connect, true, 'pen-connect')
      ),
  };
};

export default usePenActions;
