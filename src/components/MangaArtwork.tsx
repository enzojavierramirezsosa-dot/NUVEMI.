import React from 'react';
import type { AvatarId, MangaSeries, VerificationTier } from '../types/zanderhub';

export const VerifiedBadge: React.FC<{
  tier?: VerificationTier;
  badgeLabel?: string;
  size?: 'sm' | 'md';
}> = ({ tier = 'none', badgeLabel, size = 'sm' }) => {
  const normalizedTier = tier === 'verified' ? 'diamond' : tier;
  if (normalizedTier === 'none') return null;

  const dim = size === 'md' ? 'w-[18px] h-[18px]' : 'w-4 h-4';

  const badgeStyles: Record<
    Exclude<VerificationTier, 'none' | 'verified'>,
    { fill: string; checkFill: string; defaultLabel: string }
  > = {
    creator: {
      fill: '#E2C044',
      checkFill: '#121126',
      defaultLabel: 'Oro · Creador oficial de Nuvemi',
    },
    diamond: {
      fill: '#38BDF8',
      checkFill: '#0B172A',
      defaultLabel: 'Diamante · Usuario verificado de la comunidad',
    },
    emerald: {
      fill: '#10B981',
      checkFill: '#052E16',
      defaultLabel: 'Esmeralda · Empresa o negocio verificado',
    },
    ruby: {
      fill: '#F43F5E',
      checkFill: '#FFFFFF',
      defaultLabel: 'Rubí · Creador de manga o novelas verificado',
    },
  };

  const style = badgeStyles[normalizedTier];
  const label = badgeLabel
    ? `${style.defaultLabel} (${badgeLabel})`
    : style.defaultLabel;

  return (
    <span
      className="inline-flex items-center shrink-0"
      title={label}
      aria-label={label}
      data-verification-tier={normalizedTier}
    >
      <svg
        viewBox="0 0 22 22"
        className={dim}
        role="img"
        aria-hidden="true"
      >
        <path
          fill={style.fill}
          d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816Z"
        />
        <path
          fill={style.checkFill}
          d="M9.662 14.85 6.433 11.62l1.42-1.42 1.809 1.81 4.486-4.487 1.42 1.42-5.906 5.907Z"
        />
      </svg>
    </span>
  );
};

export const UserAvatar: React.FC<{
  avatarId: AvatarId;
  name: string;
  avatarImageUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ avatarId, name, avatarImageUrl, size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
      ? 'w-16 h-16 text-xl'
      : 'w-10 h-10 text-sm';

  const palettes: Record<AvatarId, { bg: string; ring: string; text: string }> = {
    zander: { bg: 'from-[#3B1F6E] to-[#12101E]', ring: 'border-[#A855F7]/50', text: 'text-[#C084FC]' },
    animelover: { bg: 'from-[#3B1E54] to-[#1D1230]', ring: 'border-amber-400/40', text: 'text-amber-300' },
    kuro: { bg: 'from-[#1E293B] to-[#0F172A]', ring: 'border-purple-400/40', text: 'text-purple-300' },
    sakura: { bg: 'from-[#4A1942] to-[#231026]', ring: 'border-pink-400/40', text: 'text-pink-300' },
  };

  const p = palettes[avatarId] ?? palettes.zander;
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'NV';

  if (avatarImageUrl) {
    return (
      <img
        src={avatarImageUrl}
        alt={`Foto de perfil de ${name}`}
        className={`${dims} rounded-full shrink-0 object-cover border-2 ${p.ring} bg-[#12101E]`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full shrink-0 border ${p.ring} bg-gradient-to-br ${p.bg} flex items-center justify-center font-display font-bold ${p.text} select-none`}
      aria-label={`Avatar de ${name}`}
    >
      {initials}
    </div>
  );
};

export const MangaCoverCard: React.FC<{
  manga: MangaSeries;
  className?: string;
}> = ({ manga, className = 'w-full h-full' }) => {
  if (manga.coverImageUrl) {
    return (
      <img
        src={manga.coverImageUrl}
        alt={`Portada de ${manga.title}`}
        referrerPolicy="no-referrer"
        className={`${className} object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} relative overflow-hidden flex flex-col justify-between p-3 bg-gradient-to-br from-[#1A182B] via-[#12101E] to-[#0B0A12] border border-white/10 select-none`}
      aria-label={`Portada tipográfica de ${manga.title}`}
    >
      <div
        className="w-6 h-1 rounded-full"
        style={{ backgroundColor: manga.accentColor || '#A855F7' }}
      />
      <div className="space-y-1">
        <p className="font-display font-bold text-xs sm:text-sm leading-tight text-white line-clamp-3">
          {manga.title}
        </p>
        <p className="text-[10px] text-slate-400 truncate">{manga.author}</p>
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400 border-t border-white/10 pt-1.5">
        <span className="truncate">{manga.chapterLabel}</span>
      </div>
    </div>
  );
};
