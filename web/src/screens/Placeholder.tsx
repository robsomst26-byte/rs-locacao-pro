import React from 'react';

export function Placeholder({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="card p-3">
      <div className="text-white fw-semibold">{title}</div>
      <div className="text-white-50 small mt-1">{subtitle}</div>
    </div>
  );
}

