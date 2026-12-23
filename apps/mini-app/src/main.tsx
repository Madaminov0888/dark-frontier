import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/rye/latin-400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './design/tokens.css';
import './design/prototype.css';
import './design/beta.css';
import { applyStill } from './features/menu/Settings';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

window.Sound.init({ base: 'sound/' });
applyStill();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
