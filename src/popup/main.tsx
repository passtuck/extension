import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../app/src/styles.css';
import '../../../app/src/theme';
import { App } from './App';
import './styles/main.scss';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
