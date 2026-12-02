import React from 'react';
import type {AvatarVisorStyle, OperativeColorId} from '../shared/types';

export const OPERATIVE_PALETTES: Record<
  OperativeColorId,
  {
    label: string;
    suitPrimary: string;
    suitDark: string;
    trim: string;
    visorGlow: string;
  }
> = {
  crimson: {
    label: 'Crimson',
    suitPrimary: '#E11D48',
    suitDark: '#881337',
    trim: '#FDA4AF',
    visorGlow: '#FF2A4B',
  },
  cobalt: {
    label: 'Cobalt',
    suitPrimary: '#0284C7',
    suitDark: '#0C4A6E',
    trim: '#7DD3FC',
    visorGlow: '#00D2FF',
  },
  amber: {
    label: 'Amber',
    suitPrimary: '#D97706',
    suitDark: '#78350F',
    trim: '#FCD34D',
    visorGlow: '#FBBF24',
  },
  emerald: {
    label: 'Emerald',
    suitPrimary: '#059669',
    suitDark: '#064E3B',
    trim: '#6EE7B7',
    visorGlow: '#34D399',
  },
  violet: {
    label: 'Violet',
    suitPrimary: '#7C3AED',
    suitDark: '#4C1D95',
    trim: '#C4B5FD',
    visorGlow: '#A78BFA',
  },
  titanium: {
    label: 'Titanium',
    suitPrimary: '#64748B',
    suitDark: '#334155',
    trim: '#E2E8F0',
    visorGlow: '#38BDF8',
  },
  coral: {
    label: 'Coral',
    suitPrimary: '#EA580C',
    suitDark: '#7C2D12',
    trim: '#FDBA74',
    visorGlow: '#FB923C',
  },
  cyan: {
    label: 'Cyan',
    suitPrimary: '#0891B2',
    suitDark: '#164E63',
    trim: '#67E8F9',
    visorGlow: '#22D3EE',
  },
};

interface OperativeAvatarProps {
  color: OperativeColorId;
  visor: AvatarVisorStyle;
  size?: number;
  animateIdle?: boolean;
  eliminated?: boolean;
  roleTint?: 'HUNTER' | 'SHADOW' | null;
  className?: string;
}

export const OperativeAvatar: React.FC<OperativeAvatarProps> = ({
  color,
  visor,
  size = 64,
  animateIdle = false,
  eliminated = false,
  roleTint = null,
  className = '',
}) => {
  const palette = OPERATIVE_PALETTES[color] ?? OPERATIVE_PALETTES.cobalt;
  const visorFill =
    roleTint === 'HUNTER'
      ? '#FF2A4B'
      : roleTint === 'SHADOW'
        ? '#00D2FF'
        : palette.visorGlow;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${
        animateIdle && !eliminated ? 'animate-operative-float' : ''
      } ${eliminated ? 'opacity-45 grayscale' : ''} ${className}`}
      style={{width: size, height: size}}
    >
      <svg
        viewBox="0 0 80 88"
        fill="none"
        className="h-full w-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.55)]"
        aria-hidden="true"
      >
        {/* Ground shadow ellipse */}
        <ellipse cx="40" cy="82" rx="22" ry="4" fill="#020617" fillOpacity="0.65" />

        {/* Back tactical stealth cloak / exo-thruster pack */}
        <path
          d="M19 36L12 66L25 62V36H19Z"
          fill={palette.suitDark}
          stroke="#0F172A"
          strokeWidth="2"
        />
        <path
          d="M61 36L68 66L55 62V36H61Z"
          fill={palette.suitDark}
          stroke="#0F172A"
          strokeWidth="2"
        />

        {/* Lower armored boots */}
        <path
          d="M25 61H36V76C36 78.2 34.2 80 32 80H27C25.9 80 25 79.1 25 78V61Z"
          fill={palette.suitDark}
          stroke="#0F172A"
          strokeWidth="2"
        />
        <path
          d="M44 61H55V78C55 79.1 54.1 80 53 80H48C45.8 80 44 78.2 44 76V61Z"
          fill={palette.suitDark}
          stroke="#0F172A"
          strokeWidth="2"
        />

        {/* Armored chest / torso plate */}
        <path
          d="M22 38C22 33 26 30 31 30H49C54 30 58 33 58 38V61C58 63.5 56 65 53.5 65H26.5C24 65 22 63.5 22 61V38Z"
          fill={palette.suitPrimary}
          stroke="#0F172A"
          strokeWidth="2.2"
        />
        {/* Chest core seam */}
        <path
          d="M32 39L40 45L48 39V54L40 58L32 54V39Z"
          fill={palette.suitDark}
          stroke={palette.trim}
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <circle cx="40" cy="48" r="3" fill={visorFill} />

        {/* Angular exo-helmet */}
        <path
          d="M23 19C23 10.5 30 6 40 6C50 6 57 10.5 57 19V31C57 34.5 54 37 50 37H30C26 37 23 34.5 23 31V19Z"
          fill={palette.suitPrimary}
          stroke="#0F172A"
          strokeWidth="2.2"
        />
        {/* Helmet brow crest */}
        <path
          d="M32 7L40 12L48 7"
          stroke={palette.trim}
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Visor styles */}
        {visor === 'tactical' && (
          <path
            d="M27 20L35 17H45L53 20L50 28H30L27 20Z"
            fill="#090D16"
            stroke={visorFill}
            strokeWidth="2"
          />
        )}
        {visor === 'stealth' && (
          <>
            <path d="M27 21L38 23L35 28L27 25V21Z" fill={visorFill} />
            <path d="M53 21L42 23L45 28L53 25V21Z" fill={visorFill} />
          </>
        )}
        {visor === 'recon' && (
          <rect
            x="27"
            y="18"
            width="26"
            height="9"
            rx="4.5"
            fill="#090D16"
            stroke={visorFill}
            strokeWidth="2"
          />
        )}
        {visor === 'vanguard' && (
          <path
            d="M27 18H53L48 29H32L27 18Z"
            fill="#090D16"
            stroke={visorFill}
            strokeWidth="2"
          />
        )}

        {/* Visor highlight glint */}
        {!eliminated && visor !== 'stealth' && (
          <path
            d="M32 21H42"
            stroke={visorFill}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        )}

        {/* Eliminated X mark */}
        {eliminated && (
          <path
            d="M28 15L52 33M52 15L28 33"
            stroke="#FF2A4B"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
};
