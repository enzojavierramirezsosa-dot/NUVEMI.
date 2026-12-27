import React, { useEffect, useState } from 'react';
import { Bookmark, Check, FolderPlus, X } from 'lucide-react';
import type { CommunityPost, SavedCollection } from '../types/zanderhub';

interface SaveCollectionModalProps {
  isOpen: boolean;
  post: CommunityPost | null;
  collections: SavedCollection[];
  assignedCollectionIds: string[];
  onToggleCollection: (postId: string, collectionId: string) => void;
  onCreateCollection: (name: string) => string | undefined;
  onRemoveBookmark: (postId: string) => void;
  onClose: () => void;
}

export const SaveCollectionModal: React.FC<SaveCollectionModalProps> = ({
  isOpen,
  post,
  collections,
  assignedCollectionIds,
  onToggleCollection,
  onCreateCollection,
  onRemoveBookmark,
  onClose,
}) => {
  const [newCollectionName, setNewCollectionName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !post) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onCreateCollection(newCollectionName);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setNewCollectionName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guardar en colecciones"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Bookmark className="w-4 h-4 text-[#C084FC] shrink-0" />
            <h2 className="text-sm font-bold text-white truncate">
              Guardar en colecciones
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de colecciones"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <p className="text-xs text-slate-300 line-clamp-2 border-l-2 border-[#A855F7]/60 pl-3">
            {post.content || `Publicación de ${post.author}`}
          </p>

          <div className="space-y-1.5">
            {collections.map((col) => {
              const active = assignedCollectionIds.includes(col.id);
              return (
                <button
                  key={col.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleCollection(post.id, col.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#A855F7]/15 border-[#A855F7] text-white'
                      : 'bg-[#0E0D16] border-[#27243D] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="truncate">{col.name}</span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                      active
                        ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                        : 'border-slate-600'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreate} className="space-y-2 pt-2 border-t border-white/10">
            <label
              htmlFor="new-collection-input"
              className="text-xs font-semibold text-slate-300 block"
            >
              Crear colección nueva
            </label>
            <div className="flex gap-2">
              <input
                id="new-collection-input"
                type="text"
                maxLength={40}
                value={newCollectionName}
                onChange={(e) => {
                  setNewCollectionName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ej. Teorías de One Piece..."
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-slate-100 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Crear</span>
              </button>
            </div>
            {error && (
              <p className="text-xs text-rose-400" role="alert">
                {error}
              </p>
            )}
          </form>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            {post.bookmarkedByMe ? (
              <button
                type="button"
                onClick={() => {
                  onRemoveBookmark(post.id);
                  onClose();
                }}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/10 transition-colors"
              >
                Quitar de guardados
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold transition-colors"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
