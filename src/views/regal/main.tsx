import { mountView } from '@shared';

import App from './App.tsx';
import messages from './messages.json';

mountView('regal', App, messages);
