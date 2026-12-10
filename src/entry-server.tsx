import React from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import type { Design } from './lib/design';

export function renderRoute(pathname: string, design: Design = 'new'): string {
  return renderToString(
    <React.StrictMode>
      <App initialPath={pathname} initialDesign={design} />
    </React.StrictMode>
  );
}
