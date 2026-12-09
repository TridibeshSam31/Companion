import React from 'react';

export interface StatusPillProps {
  label: string;
  tone: 'connected' | 'paused' | 'disconnected';
}

export const StatusPill: React.FC<StatusPillProps> = ({ label, tone }) => {
  return (
    <span className={`status-pill ${tone}`} role="status">
      <span className="dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
