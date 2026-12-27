import React, { useMemo, useState } from 'react';
import {
  AtSign,
  Bookmark,
  BookOpen,
  CheckCheck,
  Heart,
  MessageCircle,
  Share2,
} from 'lucide-react';
import type { NotificationItem } from '../types/zanderhub';
import {
  filterActivityNotifications,
  REACTION_CATALOG,
} from '../utils/sisLogic';
import { UserAvatar } from './MangaArtwork';

type ActivityFilter = 'all' | 'reactions' | 'comments' | 'shares';

interface AlertsViewProps {
  alerts: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenAlert: (alert: NotificationItem) => void;
}

const ACTIVITY_FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'reactions', label: 'Reacciones' },
  { id: 'comments', label: 'Comentarios' },
  { id: 'shares', label: 'Compartidos / Guardados' },
];

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  onMarkAllRead,
  onOpenAlert,
}) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const unreadCount = alerts.filter((a) => !a.read).length;
  const visibleAlerts = useMemo(
    () => filterActivityNotifications(alerts, filter),
    [alerts, filter]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-white">Historial de actividad</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {unreadCount > 0
              ? `${unreadCount} sin leer · Reacciones, comentarios, menciones y compartidos`
              : 'Estás al día con las interacciones de tu comunidad'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-[#C084FC] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            Marcar todo leído
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filtrar historial de actividad"
      >
        {ACTIVITY_FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                  : 'bg-[#151422] border-[#27243D] text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {visibleAlerts.length === 0 ? (
        <div className="rounded-2xl bg-[#151422] border border-[#27243D] p-8 text-center space-y-1.5">
          <p className="text-sm font-semibold text-white">
            Sin actividad en esta categoría
          </p>
          <p className="text-xs text-slate-400">
            Aquí verás quién reacciona, comenta, te menciona, comparte o guarda tus publicaciones.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#151422] border border-[#27243D] divide-y divide-white/5 overflow-hidden">
          {visibleAlerts.map((item) => {
            const reactionEmoji =
              item.type === 'reaction' && item.reactionType
                ? REACTION_CATALOG[item.reactionType].emoji
                : null;

            const Icon =
              item.type === 'like' || item.type === 'reaction'
                ? Heart
                : item.type === 'mention'
                ? AtSign
                : item.type === 'share'
                ? Share2
                : item.type === 'save'
                ? Bookmark
                : item.type === 'release'
                ? BookOpen
                : MessageCircle;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenAlert(item)}
                className={`w-full text-left p-4 flex items-start gap-3.5 transition-colors hover:bg-white/5 ${
                  item.read ? 'opacity-80' : 'bg-[#1A182B]/60'
                }`}
              >
                <div className="relative shrink-0">
                  <UserAvatar
                    avatarId={item.avatarId}
                    name={item.actor}
                    avatarImageUrl={item.actorAvatarImageUrl}
                    size="md"
                  />
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#100F1A] border border-white/15 flex items-center justify-center text-[#C084FC] text-[11px]">
                    {reactionEmoji ?? <Icon className="w-3 h-3" />}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm text-slate-200 leading-snug">
                    <span className="font-semibold text-white">{item.actor} </span>
                    {item.actorHandle && (
                      <span className="text-xs text-slate-400 mr-1">
                        ({item.actorHandle})
                      </span>
                    )}
                    {item.message}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>{item.timeAgo}</span>
                    {!item.read && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#C084FC] font-semibold">Nueva</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
