import { Button, ButtonGroup, ContentModal } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import { PenFile, usePen } from '@app/FilesContext.tsx';
import { useCatalog } from '@app/catalog/CatalogContext.tsx';

import cn from '@utils/classnames.ts';

import { normalizeFileName } from '../../logic/names.ts';
import styles from './PenFile.module.css';

const PenFiles: React.FC<{
  className?: string;
  file: PenFile;
}> = ({ className = '', file }) => {
  const { removeFile } = usePen();
  const { productsByFile } = useCatalog();
  const product = productsByFile[normalizeFileName(file.name)]?.[0] || null;
  const [deleteModal, setDeleteModal] = React.useState<boolean>(false);
  const [deletePending, setDeletePending] = React.useState<boolean>(false);
  const { formatMessage } = useIntl();
  return (
    <div className={cn(className, styles.root)}>
      {deleteModal && (
        <ContentModal
          title={formatMessage({ id: 'pen.file.delete' })}
          onClose={() => setDeleteModal(false)}
          full={false}
        >
          <div className={styles.deleteDesc}>
            <p>{formatMessage({ id: 'pen.file.delete.confirm' })}</p>
            <p>{file.name}</p>
          </div>
          <ButtonGroup align="center">
            <Button
              loading={deletePending}
              onClick={() => {
                setDeletePending(true);
                removeFile(file.name).finally(() => {
                  setDeletePending(false);
                  setDeleteModal(false);
                });
              }}
            >
              {formatMessage({ id: 'pen.file.delete.confirmed' })}
            </Button>
          </ButtonGroup>
        </ContentModal>
      )}
      {product?.name || file.name.replace('.gme', '')}
      <button onClick={() => setDeleteModal(true)} className={styles.delete}>
        {formatMessage({ id: 'pen.file.delete.action' })}
      </button>
    </div>
  );
};

export default PenFiles;
