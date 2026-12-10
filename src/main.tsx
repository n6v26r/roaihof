import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';
import { getDesign } from './lib/design';
import './styles/app.css';
import './styles/refinements.css';
import './styles/overhaul.css';
import './styles/ledger.css';
import './styles/classic.css';
import './styles/interactions.css';
import './styles/medals.css';
import './styles/theme-menu.css';

const root = document.getElementById('root')!;
const app = (
  <React.StrictMode>
    <App initialDesign={getDesign()} />
  </React.StrictMode>
);

if (root.hasChildNodes()) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
