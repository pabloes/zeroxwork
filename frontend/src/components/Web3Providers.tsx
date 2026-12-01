import React, { ReactNode } from 'react';
import { WagmiProvider } from 'wagmi';
import { ConnectKitProvider } from 'connectkit';
import { wagmiConfig } from '../wagmi-config';

/**
 * Wagmi y ConnectKit, que entre los dos son 2,5 MB de los que casi nadie
 * necesita ni un byte: solo hacen falta en /account y en el boton de donar.
 * Por eso viven aqui y no en main.tsx, y a este fichero solo se llega por el
 * import() de Web3Gate. Quien importe esto de arriba vuelve a meterlos en la
 * primera carga de toda la web.
 *
 * El QueryClientProvider se queda en main.tsx a proposito: de react-query
 * tiran casi todas las paginas, no solo las wallets.
 */
const Web3Providers: React.FC<{ children: ReactNode }> = ({ children }) => (
    <WagmiProvider config={wagmiConfig}>
        <ConnectKitProvider>
            {children}
        </ConnectKitProvider>
    </WagmiProvider>
);

export default Web3Providers;
