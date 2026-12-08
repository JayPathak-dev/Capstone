import React from 'react';

interface RiskBadgeProps {
  level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | string;
  score?: number;
  size?: 'sm' | 'md' | 'lg';
}

export const RiskBadge: React.FC<RiskBadgeProps> = ({ level, score, size = 'md' }) => {
  const normLevel = level.toUpperCase();

  let bgClass = 'bg-[#E8EFE5] text-[#174D3A] border-[#AFC7AD]';
  let dotClass = 'bg-[#236348]';

  if (normLevel === 'MODERATE') {
    bgClass = 'bg-amber-50 text-amber-800 border-amber-200';
    dotClass = 'bg-[#D97706]';
  } else if (normLevel === 'HIGH') {
    bgClass = 'bg-orange-50 text-orange-800 border-orange-200';
    dotClass = 'bg-[#C2621A]';
  } else if (normLevel === 'CRITICAL') {
    bgClass = 'bg-red-50 text-[#B91C1C] border-red-200';
    dotClass = 'bg-[#B91C1C]';
  }

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-0.5',
    lg: 'text-xs px-3 py-1 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${sizeClasses[size]} ${bgClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{normLevel}</span>
      {score !== undefined && (
        <span className="opacity-85 font-mono text-[10px] ml-0.5">({score.toFixed(1)})</span>
      )}
    </span>
  );
};
