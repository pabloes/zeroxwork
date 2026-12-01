import React, { Suspense, lazy } from 'react';
import Web3Gate from './Web3Gate';

// Lo que hace el trabajo esta en BindWalletImpl: separado para que entrar en
// la cuenta no cueste los 2,5 MB de wagmi hasta que se vayan a usar.
const BindWalletImpl = lazy(() => import('./BindWalletImpl'));

interface BindWalletProps {
    onAddWallet: () => void;
    onRemoveWallet: () => void;
}

const BindWallet: React.FC<BindWalletProps> = (props) => (
    <Web3Gate>
        <Suspense fallback={null}>
            <BindWalletImpl {...props} />
        </Suspense>
    </Web3Gate>
);

export default BindWallet;
