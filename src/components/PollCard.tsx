import React from 'react';
import { BarChart2, Check } from 'lucide-react';
import type { PostPoll } from '../types/zanderhub';
import { formatCompactCount } from '../utils/zanderLogic';
import {
  formatPollTimeRemaining,
  getPollResultsSummary,
  isPollExpired,
} from '../utils/publishingLogic';

interface PollCardProps {
  poll: PostPoll;
  myVoteOptionId?: string | null;
  onVote: (optionId: string) => void;
}

export const PollCard: React.FC<PollCardProps> = ({
  poll,
  myVoteOptionId,
  onVote,
}) => {
  const expired = isPollExpired(poll);
  const hasVoted = Boolean(myVoteOptionId);
  const showResults = hasVoted || expired;
  const summary = getPollResultsSummary(poll);
  const timeLabel = formatPollTimeRemaining(poll);

  return (
    <div
      className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-3"
      aria-label={poll.question || 'Encuesta de la publicación'}
    >
      {poll.question && (
        <p className="text-sm font-semibold text-white">{poll.question}</p>
      )}

      <div className="space-y-2">
        {summary.options.map((opt) => {
          const isSelected = myVoteOptionId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={expired}
              onClick={() => onVote(opt.id)}
              aria-pressed={isSelected}
              className={`relative w-full min-h-[44px] rounded-xl border text-left overflow-hidden transition-colors ${
                isSelected
                  ? 'border-[#A855F7] bg-[#151422]'
                  : expired
                  ? 'border-white/10 bg-[#12101E] cursor-default'
                  : 'border-[#2E2A48] bg-[#12101E] hover:border-[#A855F7]/60'
              }`}
            >
              {showResults && (
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    isSelected ? 'bg-[#A855F7]/22' : 'bg-white/8'
                  }`}
                  style={{ width: `${opt.percent}%` }}
                />
              )}

              <div className="relative z-10 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-100 min-w-0">
                  {isSelected && (
                    <Check className="w-4 h-4 text-[#C084FC] shrink-0" />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>

                {showResults && (
                  <span className="text-xs font-mono tabular-nums font-bold text-[#C084FC] shrink-0">
                    {opt.percent}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 flex-wrap">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <BarChart2 className="w-3.5 h-3.5 text-[#C084FC]" />
          <span>
            {formatCompactCount(summary.totalVotes)}{' '}
            {summary.totalVotes === 1 ? 'voto' : 'votos'}
          </span>
          {hasVoted && !expired && (
            <span className="text-slate-500">· Pulsa otra opción para cambiar</span>
          )}
        </span>
        <span>{timeLabel}</span>
      </div>
    </div>
  );
};
