import React, { Suspense, lazy } from 'react';
import Web3Gate from './Web3Gate';

// El boton de verdad esta en DonateButtonImpl: separado para que un articulo
// sin direccion de donativos no arrastre wagmi ni ConnectKit.
const DonateButtonImpl = lazy(() => import('./DonateButtonImpl'));

interface DonateButtonProps {
    donationAddress: string;
}

const DonateButton: React.FC<DonateButtonProps> = (props) => (
    <Web3Gate>
        <Suspense fallback={null}>
            <DonateButtonImpl {...props} />
        </Suspense>
    </Web3Gate>
);

export default DonateButton;
