import React from 'react';
import ReactDOM from 'react-dom/client';
import { BubbleWindowApp } from './features/pet/CatSpeechBubble';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('bubble-root')!).render(
  <React.StrictMode>
    <BubbleWindowApp />
  </React.StrictMode>
);
