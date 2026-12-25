import type { Product } from '@shared';
import { cn } from '@shared';
import React from 'react';

import styles from './BookCover.module.css';
import { Glyph, type GlyphName } from './Pictures.tsx';

/** Cover, or the title on a plain book if there is none or it does not load. */
const BookCover: React.FC<{ book: Product; badge?: GlyphName; small?: boolean }> = ({ book, badge, small }) => {
  const [broken, setBroken] = React.useState<boolean>(false);
  const url = book.images[0]?.url;
  return (
    <div className={cn(styles.root, { [styles.small]: small })}>
      {url && !broken ? (
        <img className={styles.image} src={url} alt="" onError={() => setBroken(true)} />
      ) : (
        <div className={styles.blank}>{small ? <Glyph name="book" /> : book.name}</div>
      )}
      {badge && (
        <span className={styles.badge}>
          <Glyph name={badge} />
        </span>
      )}
    </div>
  );
};

export default BookCover;
