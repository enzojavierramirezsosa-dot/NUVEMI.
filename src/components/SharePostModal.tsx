import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Link2,
  Repeat2,
  Send,
  Share2,
  X,
} from 'lucide-react';
import type { CommunityPost } from '../types/zanderhub';
import { buildPostShareUrl } from '../utils/sisLogic';

interface SharePostModalProps {
  isOpen: boolean;
  post: CommunityPost | null;
  onRepostInHub: (
    sourcePost: CommunityPost,
    commentary: string
  ) => Promise<string | null>;
  onSendToUser: (
    post: CommunityPost,
    targetHandle: string
  ) => Promise<string | null>;
  onRecordShareLink: (post: CommunityPost) => void;
  onClose: () => void;
}

export const SharePostModal: React.FC<SharePostModalProps> = ({
  isOpen,
  post,
  onRepostInHub,
  onSendToUser,
  onRecordShareLink,
  onClose,
}) => {
  const [quoteText, setQuoteText] = useState('');
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);

  const [targetHandle, setTargetHandle] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);
  const [sendingUser, setSendingUser] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setQuoteText('');
    setQuoteError(null);
    setTargetHandle('');
    setSendError(null);
    setSendSuccess(null);
    setCopiedLink(false);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !quoting && !sendingUser) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, quoting, sendingUser, onClose]);

  if (!isOpen || !post) return null;

  const shareUrl = buildPostShareUrl(
    post.id,
    typeof window !== 'undefined' ? window.location.origin : ''
  );

  const handleRepost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quoting) return;
    setQuoting(true);
    setQuoteError(null);
    try {
      const err = await onRepostInHub(post, quoteText);
      if (err) {
        setQuoteError(err);
        return;
      }
      onClose();
    } finally {
      setQuoting(false);
    }
  };

  const handleSendDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingUser) return;
    setSendingUser(true);
    setSendError(null);
    setSendSuccess(null);
    try {
      const err = await onSendToUser(post, targetHandle);
      if (err) {
        setSendError(err);
        return;
      }
      const cleanHandle = targetHandle.trim().startsWith('@')
        ? targetHandle.trim()
        : `@${targetHandle.trim()}`;
      setSendSuccess(`Publicación enviada a ${cleanHandle}.`);
      setTargetHandle('');
    } finally {
      setSendingUser(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // Clipboard fallback in restricted headless frames
    }
    if (!copiedLink) {
      onRecordShareLink(post);
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleExternalShare = async () => {
    const snippet = `${post.author} (${post.handle}): ${post.content.slice(0, 140)}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Nuvemi · ${post.author}`,
          text: snippet,
          url: shareUrl,
        });
        onRecordShareLink(post);
        return;
      }
    } catch {
      // Fall back to copying link + snippet if user cancels or share unsupported
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${snippet}\n${shareUrl}`);
      }
    } catch {
      // Ignore clipboard failure
    }
    if (!copiedLink) {
      onRecordShareLink(post);
    }
    setCopiedLink(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Compartir publicación"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#C084FC]" />
            <h2 className="text-sm font-bold text-white">Compartir publicación</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar opciones para compartir"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* 1. Compartir dentro de Nuvemi */}
          <form onSubmit={handleRepost} className="space-y-2.5">
            <label
              htmlFor="quote-share-input"
              className="flex items-center gap-1.5 text-xs font-bold text-white"
            >
              <Repeat2 className="w-4 h-4 text-[#C084FC]" />
              <span>Compartir dentro de Nuvemi</span>
            </label>
            <textarea
              id="quote-share-input"
              rows={2}
              maxLength={400}
              value={quoteText}
              onChange={(e) => {
                setQuoteText(e.target.value);
                if (quoteError) setQuoteError(null);
              }}
              placeholder="Añade tu comentario para compartirla en el feed..."
              className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7] resize-none"
            />
            <div className="rounded-xl bg-[#0E0D16] border border-white/10 p-3 text-xs space-y-1">
              <p className="font-semibold text-white">
                {post.author}{' '}
                <span className="text-slate-400 font-normal">{post.handle}</span>
              </p>
              <p className="text-slate-300 line-clamp-2">{post.content}</p>
            </div>
            {quoteError && (
              <p className="text-xs text-rose-400" role="alert">
                {quoteError}
              </p>
            )}
            <button
              type="submit"
              disabled={quoting}
              className="w-full min-h-[42px] rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold transition-colors"
            >
              {quoting ? 'Publicando...' : 'Compartir en mi feed'}
            </button>
          </form>

          {/* 2. Enviar a otros usuarios */}
          <form
            onSubmit={handleSendDirect}
            className="space-y-2 pt-3 border-t border-white/10"
          >
            <label
              htmlFor="send-to-user-handle"
              className="flex items-center gap-1.5 text-xs font-bold text-white"
            >
              <Send className="w-3.5 h-3.5 text-[#C084FC]" />
              <span>Enviar a otro usuario de Nuvemi</span>
            </label>
            <div className="flex gap-2">
              <input
                id="send-to-user-handle"
                type="text"
                maxLength={32}
                value={targetHandle}
                onChange={(e) => {
                  setTargetHandle(e.target.value);
                  if (sendError) setSendError(null);
                  if (sendSuccess) setSendSuccess(null);
                }}
                placeholder="@usuario"
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
              />
              <button
                type="submit"
                disabled={sendingUser || !targetHandle.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] disabled:opacity-50 text-slate-100 hover:text-white text-xs font-bold transition-colors shrink-0"
              >
                {sendingUser ? 'Enviando...' : 'Enviar'}
              </button>
            </div>
            {sendError && (
              <p className="text-xs text-rose-400" role="alert">
                {sendError}
              </p>
            )}
            {sendSuccess && (
              <p className="text-xs text-emerald-400" role="status">
                {sendSuccess}
              </p>
            )}
          </form>

          {/* 3 & 4. Copiar enlace y Compartir externamente */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={handleCopyLink}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 border transition-colors ${
                copiedLink
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0E0D16] border-[#27243D] text-slate-200 hover:border-white/30'
              }`}
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Enlace copiado</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 text-[#C084FC]" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExternalShare}
              className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold bg-[#0E0D16] border border-[#27243D] text-slate-200 hover:border-[#A855F7]/50 hover:text-white inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-[#C084FC]" />
              <span>Compartir externamente</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
