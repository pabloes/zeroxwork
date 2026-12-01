import React, { ReactNode, Suspense, lazy } from 'react';

const Web3Providers = lazy(() => import('./Web3Providers'));

/**
 * Pone los proveedores de wallet alrededor de lo que se le de, trayendolos de
 * la red en ese momento. Mientras viajan no hay nada que enseñar: lo que va
 * dentro son botones de wallet, y un hueco vacio dice menos mentiras que un
 * "cargando" para algo que casi nadie va a pulsar.
 */
const Web3Gate: React.FC<{ children: ReactNode }> = ({ children }) => (
    <Suspense fallback={null}>
        <Web3Providers>{children}</Web3Providers>
    </Suspense>
);

export default Web3Gate;
