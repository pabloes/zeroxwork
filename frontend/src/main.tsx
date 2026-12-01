import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Import UIkit CSS and JS
import 'uikit/dist/js/uikit.min.js';
import 'uikit/dist/js/uikit-icons.min.js';
import './styles/main.scss';
import 'primeicons/primeicons.css';
import { PrimeReactProvider } from 'primereact/api';
import 'primeflex/primeflex.css';
import 'primereact/resources/primereact.css';
import 'primereact/resources/themes/lara-light-indigo/theme.css';

const queryClient = new QueryClient()

// Wagmi y ConnectKit ya no envuelven la web entera: llegan con Web3Gate alli
// donde se usa una wallet (components/Web3Gate.tsx). Eran 2,5 MB que se bajaba
// hasta quien solo venia a leer un articulo.
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
        <QueryClientProvider client={queryClient}>
            <PrimeReactProvider>
                <App />
            </PrimeReactProvider>
        </QueryClientProvider>
    </React.StrictMode>,
);
