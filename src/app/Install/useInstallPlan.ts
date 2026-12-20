import React from 'react';

import { usePenFiles } from '@app/FilesContext.tsx';
import { Product } from '@app/catalog/types.ts';
import { useGmeFileStore } from '@app/storage/StorageContext.tsx';

import { InstallPlan, planInstall } from '../../logic/installState.ts';

/** Install plan of a product from the pen, the kept copies and the confirmed sizes. */
export const useInstallPlan = (product: Product): InstallPlan => {
  const { files } = usePenFiles();
  const { savedFiles, confirmedSizes } = useGmeFileStore();
  return React.useMemo(
    () => planInstall(product.gameFiles, files, savedFiles, confirmedSizes),
    [product.gameFiles, files, savedFiles, confirmedSizes]
  );
};
