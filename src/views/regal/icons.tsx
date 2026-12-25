import React from 'react';

const Svg: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const CheckIcon = () => (
  <Svg>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const DownloadIcon = () => (
  <Svg>
    <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
  </Svg>
);
export const FolderIcon = () => (
  <Svg>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </Svg>
);
export const BackIcon = () => (
  <Svg>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);
export const NextIcon = () => (
  <Svg>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const SearchIcon = () => (
  <Svg size={20}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15.2 15.2L20 20" />
  </Svg>
);
export const WarnIcon = () => (
  <Svg>
    <path d="M12 5v9M12 18.5v.5" />
  </Svg>
);
export const PenIcon = () => (
  <Svg>
    <path d="M4 20l1.6-5.4L16.2 4a2.4 2.4 0 0 1 3.4 0l.4.4a2.4 2.4 0 0 1 0 3.4L9.4 18.4z" />
  </Svg>
);
