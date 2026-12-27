import React, { useEffect, useRef, useState } from 'react';
import { Heart, SmilePlus } from 'lucide-react';
import type { ReactionCounts, ReactionType } from '../types/zanderhub';
import {
  getReactionBreakdown,
  getTotalReactionsCount,
  normalizeReactionCounts,
  REACTION_CATALOG,
  REACTION_TYPES,
} from '../utils/sisLogic';
import { formatCompactCount } from '../utils/zanderLogic';

interface ReactionPickerProps {
  reactionCounts?: Partial<ReactionCounts>;
  fallbackLikes?: number;
  fallbackExtraReactions?: number;
  myReaction?: ReactionType | null;
  onSelectReaction: (reaction: ReactionType) => void;
  variant?: 'post' | 'comment';
  targetLabel?: string;
}

export const ReactionPicker: React.FC<ReactionPickerProps> = ({
  reactionCounts,
  fallbackLikes = 0,
  fallbackExtraReactions = 0,
  myReaction = null,
  onSelectReaction,
  variant = 'post',
  targetLabel = 'publicación',
}) => {
  const [open, setOpen] = useState(false);
  const [popping, setPopping] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const counts = normalizeReactionCounts(
    reactionCounts,
    fallbackLikes,
    fallbackExtraReactions
  );
  const total = getTotalReactionsCount(counts);
  const breakdown = getReactionBreakdown(counts);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleTriggerReaction = (type: ReactionType) => {
    if (myReaction !== type) {
      setPopping(true);
      window.setTimeout(() => setPopping(false), 260);
    }
    onSelectReaction(type);
    setOpen(false);
  };

  const activeMeta = myReaction ? REACTION_CATALOG[myReaction] : null;
  const primaryActionType: ReactionType = myReaction ?? 'like';

  if (variant === 'comment') {
    return (
      <div className="relative inline-flex items-center gap-1" ref={containerRef}>
        <button
          type="button"
          onClick={() => handleTriggerReaction(primaryActionType)}
          aria-pressed={myReaction !== null}
          aria-label={
            myReaction
              ? `Quitar reacción ${activeMeta?.label} (${total})`
              : `Me gusta en ${targetLabel} (${total})`
          }
          className={`inline-flex items-center gap-1 min-h-[32px] px-2 rounded-lg text-[11px] font-semibold tabular-nums transition-all duration-150 active:scale-90 ${
            activeMeta
              ? activeMeta.toneClass
              : 'text-slate-400 hover:text-rose-300 hover:bg-white/5 border border-transparent'
          }`}
        >
          {activeMeta ? (
            <span className={popping ? 'zander-heart-pop' : ''} aria-hidden="true">
              {activeMeta.emoji}
            </span>
          ) : (
            <Heart
              className={`w-3.5 h-3.5 ${popping ? 'zander-heart-pop' : ''}`}
            />
          )}
          <span>{formatCompactCount(total)}</span>
        </button>

        <button
          type="button"
          onClick={() => setOpen((cur) => !cur)}
          aria-expanded={open}
          aria-label={`Elegir reacción para ${targetLabel}`}
          title="Reaccionar"
          className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#C084FC] hover:bg-white/5 transition-colors"
        >
          <SmilePlus className="w-3.5 h-3.5" />
        </button>

        {breakdown.length > 0 && (
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums ml-0.5">
            {breakdown.slice(0, 3).map((b) => (
              <span key={b.type} title={`${b.label}: ${b.count}`}>
                {b.emoji}
              </span>
            ))}
          </span>
        )}

        {open && (
          <div
            role="menu"
            aria-label="Selector de reacciones"
            className="absolute left-0 bottom-9 z-30 flex items-center gap-1 p-1.5 rounded-xl bg-[#1A182B] border border-[#363254] shadow-2xl"
          >
            {REACTION_TYPES.map((type) => {
              const item = REACTION_CATALOG[type];
              const isSelected = myReaction === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="menuitem"
                  onClick={() => handleTriggerReaction(type)}
                  title={item.label}
                  aria-label={item.label}
                  className={`min-h-[36px] min-w-[36px] px-1.5 rounded-lg text-base flex items-center justify-center transition-transform hover:scale-115 ${
                    isSelected
                      ? 'bg-[#A855F7]/25 ring-1 ring-[#A855F7]'
                      : 'hover:bg-white/10'
                  }`}
                >
                  {item.emoji}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-1.5" ref={containerRef}>
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          title={activeMeta ? `${activeMeta.label} (tocar para quitar)` : 'Me gusta'}
          onClick={() => handleTriggerReaction(primaryActionType)}
          aria-pressed={myReaction !== null}
          aria-label={
            activeMeta
              ? `${activeMeta.label} (${total}) en ${targetLabel}`
              : `Me gusta (${total}) en ${targetLabel}`
          }
          className={`group inline-flex items-center gap-2 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold tabular-nums border transition-all duration-150 active:scale-90 ${
            activeMeta
              ? activeMeta.toneClass
              : 'text-slate-300 border-transparent hover:text-rose-300 hover:bg-rose-500/10'
          }`}
        >
          {activeMeta ? (
            <span
              className={`text-sm leading-none ${popping ? 'zander-heart-pop' : ''}`}
              aria-hidden="true"
            >
              {activeMeta.emoji}
            </span>
          ) : (
            <Heart
              className={`w-4 h-4 transition-transform duration-150 group-hover:scale-110 ${
                popping ? 'zander-heart-pop' : ''
              }`}
            />
          )}
          <span>{activeMeta ? activeMeta.label : 'Me gusta'}</span>
          {total > 0 && (
            <span className="font-mono tabular-nums">
              {formatCompactCount(total)}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setOpen((cur) => !cur)}
          aria-expanded={open}
          aria-label={`Más reacciones para ${targetLabel}`}
          title="¿Qué te pareció esta publicación?"
          className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
            open
              ? 'bg-[#A855F7]/15 border-[#A855F7]/50 text-[#C084FC]'
              : 'border-transparent text-slate-300 hover:text-[#C084FC] hover:bg-white/5'
          }`}
        >
          <SmilePlus className="w-4 h-4" />
          <span className="hidden sm:inline">Reaccionar</span>
        </button>

        {breakdown.length > 0 && (
          <div
            className="inline-flex items-center gap-2.5 pl-1 text-xs text-slate-300 tabular-nums"
            aria-label="Desglose de reacciones"
          >
            {breakdown.map((entry) => (
              <button
                key={entry.type}
                type="button"
                onClick={() => handleTriggerReaction(entry.type)}
                title={`${entry.label}: ${entry.count}`}
                className={`inline-flex items-center gap-1 text-xs transition-colors hover:text-white ${
                  myReaction === entry.type
                    ? 'text-[#C084FC] font-bold'
                    : 'text-slate-300'
                }`}
              >
                <span aria-hidden="true">{entry.emoji}</span>
                <span className="font-mono">{formatCompactCount(entry.count)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="¿Qué te pareció esta publicación?"
          className="absolute left-0 bottom-12 z-30 w-[320px] sm:w-[390px] rounded-2xl bg-[#1A182B] border border-[#363254] shadow-2xl p-3 space-y-2"
        >
          <p className="text-[11px] font-semibold text-slate-300 px-1">
            ¿Qué te pareció esta publicación?
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {REACTION_TYPES.map((type) => {
              const item = REACTION_CATALOG[type];
              const isSelected = myReaction === type;
              const count = counts[type] || 0;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleTriggerReaction(type)}
                  className={`min-h-[42px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-1.5 text-xs font-semibold border transition-colors ${
                    isSelected
                      ? 'bg-[#A855F7]/20 border-[#A855F7] text-white'
                      : 'bg-[#100F1A] border-[#27243D] text-slate-200 hover:border-white/30'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span className="text-base leading-none">{item.emoji}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {count > 0 && (
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {formatCompactCount(count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
