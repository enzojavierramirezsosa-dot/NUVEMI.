import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { PostSpoilerConfig } from '../types/zanderhub';
import { parseSpoilerSegments } from '../utils/publishingLogic';

interface SpoilerContentProps {
  text: string;
  spoiler?: PostSpoilerConfig;
  renderPlainText: (chunk: string) => React.ReactNode;
}

export const SpoilerContent: React.FC<SpoilerContentProps> = ({
  text,
  spoiler,
  renderPlainText,
}) => {
  const [postSpoilerRevealed, setPostSpoilerRevealed] = useState(false);
  const [revealedInlineIds, setRevealedInlineIds] = useState<Record<number, boolean>>({});

  if (!text.trim()) return null;

  const isWholeTextHidden =
    Boolean(spoiler?.enabled && spoiler?.hideText !== false) && !postSpoilerRevealed;

  const segments = parseSpoilerSegments(text);

  if (isWholeTextHidden) {
    return (
      <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
            <EyeOff className="w-4 h-4 shrink-0" />
            <span>
              {spoiler?.warningLabel?.trim()
                ? `Contiene spoilers · ${spoiler.warningLabel}`
                : 'Contiene spoilers de trama o capítulos recientes'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPostSpoilerRevealed(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-xs font-bold text-[#C084FC] hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Mostrar texto</span>
          </button>
        </div>
        <p
          aria-hidden="true"
          className="text-sm text-slate-400 select-none blur-sm line-clamp-2 pointer-events-none"
        >
          {text.replace(/\|\|/g, '')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {spoiler?.enabled && spoiler?.hideText !== false && postSpoilerRevealed && (
        <div className="flex items-center justify-between gap-2 text-xs text-amber-300/90">
          <span>
            {spoiler.warningLabel
              ? `Spoiler revelado · ${spoiler.warningLabel}`
              : 'Spoiler revelado'}
          </span>
          <button
            type="button"
            onClick={() => setPostSpoilerRevealed(false)}
            className="text-xs font-semibold text-slate-400 hover:text-white underline"
          >
            Ocultar de nuevo
          </button>
        </div>
      )}

      <p className="text-[15px] leading-relaxed text-slate-100 whitespace-pre-line">
        {segments.map((seg, idx) => {
          if (seg.type === 'text') {
            return (
              <React.Fragment key={idx}>
                {renderPlainText(seg.value)}
              </React.Fragment>
            );
          }
          const isOpen = !!revealedInlineIds[idx];
          return (
            <button
              key={idx}
              type="button"
              onClick={() =>
                setRevealedInlineIds((prev) => ({
                  ...prev,
                  [idx]: !prev[idx],
                }))
              }
              aria-expanded={isOpen}
              title={isOpen ? 'Ocultar spoiler' : 'Pulsar para revelar spoiler'}
              className={`inline align-baseline rounded-md px-1.5 py-0.5 mx-0.5 text-left transition-colors ${
                isOpen
                  ? 'bg-[#1F1D33] text-slate-100'
                  : 'bg-[#0B0A12] text-transparent hover:bg-[#1A182B] select-none border border-white/10'
              }`}
            >
              <span className={isOpen ? '' : 'text-xs font-semibold text-amber-300'}>
                {isOpen ? renderPlainText(seg.value) : 'Spoiler (pulsar)'}
              </span>
            </button>
          );
        })}
      </p>
    </div>
  );
};
