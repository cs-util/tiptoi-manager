import React from 'react';
import { useIntl } from 'react-intl';

const App: React.FC = () => {
  const { formatMessage } = useIntl();
  return <main>{formatMessage({ id: 'scannen.title' })}</main>;
};

export default App;
