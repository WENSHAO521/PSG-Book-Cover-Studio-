import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles/fonts.css';
import '../src/template/jacket.css';
import '../src/template/templates.css';
import '../src/template/volume-marks.css';
import '../src/cover/masters/cover-masters.css';
import './page.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
