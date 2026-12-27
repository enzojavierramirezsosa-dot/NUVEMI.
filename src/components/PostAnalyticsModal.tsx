import React, { useEffect, useState } from 'react';
import { BarChart3, X } from 'lucide-react';
import type { CommunityPost, PostReactionRecord } from '../types/zanderhub';
import { REACTION_CATALOG } from '../utils/sisLogic';
import { computeExpandedAnalytics } from '../utils/publishingLogic';
import { formatCompactCount } from '../utils/zanderLogic';
import { fetchPostReactionsRemote } from '../services/sisFirestore';
import { UserAvatar } from './MangaArtwork';

interface PostAnalyticsModalProps {
  isOpen: boolean;
  post: CommunityPost | null;
  onClose: () => void;
}

export const PostAnalyticsModal: React.FC<PostAnalyticsModalProps> = ({
  isOpen,
  post,
  onClose,
}) => {
  const [reactors, setReactors] = useState<PostReactionRecord[]>([]);
  const [loadingReactors, setLoadingReactors] = useState(false);

  useEffect(() => {
    if (!isOpen || !post) return;
    let cancelled = false;
    setLoadingReactors(true);
    void fetchPostReactionsRemote(post.id)
      .then((list) => {
        if (!cancelled) setReactors(list);
      })
      .catch(() => {
        if (!cancelled) setReactors([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingReactors(false);
      });

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, post, onClose]);

  if (!isOpen || !post) return null;

  const metrics = computeExpandedAnalytics(post);

  const kpis: Array<{ label: string; detail: string; value: string }> = [
    {
      label: 'Reacciones',
      detail: 'Usuarios que reaccionaron',
      value: formatCompactCount(metrics.totalReactions),
    },
    {
      label: 'Comentarios',
      detail:
        metrics.repliesCount > 0
          ? `${metrics.repliesCount} respuestas · ${metrics.uniqueCommenters} participantes`
          : `${metrics.uniqueCommenters} participantes`,
      value: formatCompactCount(metrics.commentsCount),
    },
    {
      label: 'Compartidos',
      detail: 'Veces que se compartió',
      value: formatCompactCount(metrics.sharesCount),
    },
    {
      label: 'Guardados',
      detail: 'Usuarios que la guardaron',
      value: formatCompactCount(metrics.bookmarksCount),
    },
    {
      label: 'Alcance',
      detail: 'Visualizaciones registradas',
      value: formatCompactCount(metrics.reachCount),
    },
    {
      label: 'Tasa de interacción',
      detail: `${formatCompactCount(metrics.totalInteractions)} acciones totales`,
      value: `${metrics.engagementRatePercent}%`,
    },
  ];

  if (post.poll) {
    kpis.push({
      label: 'Votos en encuesta',
      detail: `${post.poll.options.length} opciones disponibles`,
      value: formatCompactCount(metrics.pollTotalVotes),
    });
  }

  if (metrics.revisionsCount > 0) {
    kpis.push({
      label: 'Revisiones',
      detail: 'Ediciones registradas',
      value: String(metrics.revisionsCount),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Actividad de la publicación"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#C084FC]" />
            <h2 className="text-sm font-bold text-white">
              Actividad de la publicación
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar estadísticas"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {kpis.map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3 space-y-0.5"
              >
                <p className="text-[11px] font-medium text-slate-400">
                  {item.label}
                </p>
                <p className="text-xl font-display font-bold text-white tabular-nums">
                  {item.value}
                </p>
                <p className="text-[11px] text-slate-500">{item.detail}</p>
              </div>
            ))}
          </div>

          {metrics.breakdown.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-xs font-bold text-white">
                Desglose por reacción
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {metrics.breakdown.map((b) => (
                  <div
                    key={b.type}
                    className="flex items-center justify-between rounded-xl bg-[#0E0D16] border border-[#27243D] px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <span>{b.emoji}</span>
                      <span>{b.label}</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#C084FC]">
                      {formatCompactCount(b.count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-white/10">
            <p className="text-xs font-bold text-white">Quiénes reaccionaron</p>
            {loadingReactors ? (
              <p className="text-xs text-slate-400">Cargando reacciones...</p>
            ) : reactors.length === 0 ? (
              <p className="text-xs text-slate-400">
                Aún no hay reacciones individuales registradas con detalle.
              </p>
            ) : (
              <div className="divide-y divide-white/5 rounded-xl bg-[#0E0D16] border border-[#27243D]">
                {reactors.map((r) => {
                  const meta = REACTION_CATALOG[r.reaction];
                  return (
                    <div
                      key={r.userId}
                      className="px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          avatarId={r.avatarId}
                          name={r.userName}
                          avatarImageUrl={r.avatarImageUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {r.userName}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {r.userHandle}
                          </p>
                        </div>
                      </div>
                      <span
                        className="text-sm shrink-0"
                        title={meta.label}
                        aria-label={meta.label}
                      >
                        {meta.emoji}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
