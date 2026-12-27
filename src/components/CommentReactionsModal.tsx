import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { PostReactionRecord } from '../types/zanderhub';
import { fetchCommentReactionsRemote } from '../services/publishingFirestore';
import { REACTION_CATALOG } from '../utils/sisLogic';
import { UserAvatar } from './MangaArtwork';

interface CommentReactionsModalProps {
  isOpen: boolean;
  postId: string | null;
  commentId: string | null;
  commentAuthor?: string;
  onClose: () => void;
}

export const CommentReactionsModal: React.FC<CommentReactionsModalProps> = ({
  isOpen,
  postId,
  commentId,
  commentAuthor,
  onClose,
}) => {
  const [reactors, setReactors] = useState<PostReactionRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !postId || !commentId) return;
    let cancelled = false;
    setLoading(true);
    void fetchCommentReactionsRemote(postId, commentId)
      .then((list) => {
        if (!cancelled) setReactors(list);
      })
      .catch(() => {
        if (!cancelled) setReactors([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, postId, commentId, onClose]);

  if (!isOpen || !postId || !commentId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Reacciones del comentario"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#C084FC] shrink-0" />
            <h2 className="text-sm font-bold text-white truncate">
              {commentAuthor
                ? `Reacciones al comentario de ${commentAuthor}`
                : 'Reacciones del comentario'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reacciones del comentario"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto">
          {loading ? (
            <p className="text-xs text-slate-400">Cargando reacciones...</p>
          ) : reactors.length === 0 ? (
            <p className="text-xs text-slate-400">
              Aún no hay reacciones registradas con detalle en este comentario.
            </p>
          ) : (
            <div className="divide-y divide-white/5 rounded-xl bg-[#0E0D16] border border-[#27243D]">
              {reactors.map((r) => {
                const meta = REACTION_CATALOG[r.reaction];
                return (
                  <div
                    key={r.userId}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2"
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
  );
};
