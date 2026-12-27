import React, { useEffect } from 'react';
import { History, X } from 'lucide-react';
import type { CommunityPost } from '../types/zanderhub';
import { getPostTypeMeta } from '../utils/publishingLogic';

interface PostEditHistoryModalProps {
  isOpen: boolean;
  post: CommunityPost | null;
  onClose: () => void;
}

export const PostEditHistoryModal: React.FC<PostEditHistoryModalProps> = ({
  isOpen,
  post,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !post) return null;

  const revisions = post.editHistory ?? [];
  const currentTypeLabel = getPostTypeMeta(post.postType).label;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Historial de ediciones"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#C084FC]" />
            <h2 className="text-sm font-bold text-white">
              Historial de ediciones
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          <div className="rounded-xl bg-[#0E0D16] border border-[#A855F7]/40 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-[#C084FC]">
                Versión actual · {currentTypeLabel}
              </span>
              {post.editedAtMs && (
                <span className="text-slate-400 tabular-nums">
                  {new Date(post.editedAtMs).toLocaleString('es-ES')}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-100 whitespace-pre-line leading-relaxed">
              {post.content}
            </p>
          </div>

          {revisions.length === 0 ? (
            <p className="text-xs text-slate-400">
              No hay versiones anteriores registradas.
            </p>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-400">
                Versiones anteriores ({revisions.length})
              </p>
              {revisions.map((rev, idx) => (
                <div
                  key={`${rev.editedAtMs}-${idx}`}
                  className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      Antes de editar{' '}
                      {rev.postType
                        ? `· ${getPostTypeMeta(rev.postType).label}`
                        : ''}
                    </span>
                    <span className="tabular-nums">
                      {new Date(rev.editedAtMs).toLocaleString('es-ES')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                    {rev.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
