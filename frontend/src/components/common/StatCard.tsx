import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subValue?: string;
  icon: LucideIcon;
  variant?: 'default' | 'danger' | 'warning' | 'success' | 'teal';
  change?: string;
  isPositive?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subValue,
  icon: Icon,
  variant = 'default',
  change,
  isPositive,
}) => {
  const variantStyles = {
    default: {
      card: 'border-[#E2E8DE] bg-white hover:border-[#AFC7AD]',
      iconBox: 'bg-[#E8EFE5] text-[#236348]',
    },
    danger: {
      card: 'border-[#E2E8DE] bg-white hover:border-red-200',
      iconBox: 'bg-red-50 text-[#B91C1C]',
    },
    warning: {
      card: 'border-[#E2E8DE] bg-white hover:border-amber-200',
      iconBox: 'bg-amber-50 text-[#D97706]',
    },
    success: {
      card: 'border-[#E2E8DE] bg-white hover:border-[#AFC7AD]',
      iconBox: 'bg-[#E8EFE5] text-[#174D3A]',
    },
    teal: {
      card: 'border-[#E2E8DE] bg-white hover:border-[#AFC7AD]',
      iconBox: 'bg-[#E8EFE5] text-[#236348]',
    },
  };

  const style = variantStyles[variant];

  return (
    <div
      className={`rounded-lg border p-5 transition-colors duration-150 shadow-card ${style.card}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#718276]">
          {title}
        </span>
        <div className={`rounded-lg p-2 ${style.iconBox}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-3.5 flex items-baseline gap-2">
        <span className="text-2xl font-bold tracking-tight text-[#20352B] font-mono">
          {value}
        </span>
        {subValue && <span className="text-xs text-[#718276]">{subValue}</span>}
      </div>
      {change && (
        <div className="mt-2 flex items-center text-xs">
          <span
            className={`font-semibold ${
              isPositive ? 'text-[#236348]' : 'text-[#B91C1C]'
            }`}
          >
            {change}
          </span>
          <span className="ml-1.5 text-[#718276]">vs. baseline sanction</span>
        </div>
      )}
    </div>
  );
};
