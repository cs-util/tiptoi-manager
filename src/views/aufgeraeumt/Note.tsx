import { cn } from '@shared';
import React from 'react';

import Icon from './Icon.tsx';
import controls from './controls.module.css';

const Note: React.FC<{ children: React.ReactNode; bad?: boolean; testId?: string }> = ({ children, bad, testId }) => (
  <div className={cn(controls.note, { [controls.bad]: Boolean(bad) })} role="status" data-testid={testId}>
    <Icon name="alert" size={20} />
    <span>{children}</span>
  </div>
);

export default Note;
