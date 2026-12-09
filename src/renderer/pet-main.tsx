import React from 'react';
import ReactDOM from 'react-dom/client';
import { FloatingPetView } from './features/pet/FloatingPetView';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('pet-root')!).render(
  <React.StrictMode>
    <FloatingPetView />
  </React.StrictMode>
);
