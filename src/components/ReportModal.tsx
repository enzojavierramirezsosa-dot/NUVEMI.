import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, ShieldAlert, X } from 'lucide-react';
import type {
  ModerationReport,
  ReportCategory,
  ReportTargetType,
  VerificationTier,
} from '../types/zanderhub';
import { REPORT_CATEGORIES } from '../utils/moderationLogic';
import { VerifiedBadge } from './MangaArtwork';

export interface ReportTargetDraft {
  targetType: ReportTargetType;
  targetId: string;
  postId?: string;
  commentId?: string;
  targetUid: string;
  targetAuthorName: string;
  targetHandle: string;
  targetVerifiedTier?: VerificationTier;
  targetPreview: string;
}

interface ReportModalProps {
  isOpen: boolean;
  target: ReportTargetDraft | null;
  onClose: () => void;
  onSubmitReport: (input: {
    target: ReportTargetDraft;
    category: ReportCategory;
    description: string;
    evidenceNote?: string;
  }) => Promise<{ report: ModerationReport | null; error: string | null }>;
  onOpenModerationCenter?: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  target,
  onClose,
  onSubmitReport,
  onOpenModerationCenter,
}) => {
  const [category, setCategory] = useState<ReportCategory>('harassment');
  const [description, setDescription] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] =
    useState<ModerationReport | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCategory('harassment');
    setDescription('');
    setEvidenceNote('');
    setError(null);
    setSubmittedReport(null);
  }, [isOpen, target?.targetType, target?.targetId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !target) return null;

  const targetTypeLabel =
    target.targetType === 'post'
      ? 'Publicación'
      : target.targetType === 'comment'
      ? 'Comentario'
      : 'Cuenta';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await onSubmitReport({
        target,
        category,
        description,
        evidenceNote: evidenceNote.trim() || undefined,
      });
      if (result.error || !result.report) {
        setError(
          result.error || 'No pudimos registrar la denuncia en este momento.'
        );
        return;
      }
      setSubmittedReport(result.report);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Denunciar ${targetTypeLabel.toLowerCase()}`}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Flag className="w-4 h-4 text-[#C084FC] shrink-0" />
            <h2 className="text-base font-bold text-white truncate">
              Denunciar {targetTypeLabel.toLowerCase()}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Cerrar formulario de denuncia"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedReport ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0">
                <p className="text-sm font-bold text-white">
                  Denuncia registrada correctamente
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Tu reporte quedó registrado con el código{' '}
                  <span className="font-mono tabular-nums font-bold text-[#C084FC]">
                    {submittedReport.caseCode}
                  </span>{' '}
                  en estado <strong className="text-white">Pendiente</strong>. Un moderador evaluará el caso de forma imparcial antes de tomar cualquier medida.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Objetivo</span>
                <span className="text-white font-semibold">
                  {targetTypeLabel} · {submittedReport.targetHandle}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Privacidad</span>
                <span className="text-slate-300">
                  Tu identidad no se muestra al usuario denunciado
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {onOpenModerationCenter && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModerationCenter();
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-[#C084FC] transition-colors"
                >
                  Ver mis denuncias
                </button>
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
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-5 space-y-4 overflow-y-auto flex-1"
          >
            {/* Target preview */}
            <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-white truncate">
                    {target.targetAuthorName}
                  </span>
                  <VerifiedBadge tier={target.targetVerifiedTier} size="sm" />
                  <span className="text-slate-400 truncate">
                    {target.targetHandle}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-400 shrink-0">
                  {targetTypeLabel}
                </span>
              </div>
              <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                {target.targetPreview}
              </p>
            </div>

            {/* Fair review notice */}
            <div className="rounded-xl bg-[#100F1A] border border-[#2E2A48] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-300">
              <ShieldAlert className="w-4 h-4 text-[#C084FC] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Una denuncia no aplica sanciones automáticas: inicia una revisión imparcial basada en pruebas, sin excepciones por insignias de verificación.
              </p>
            </div>

            {/* 10 Categories */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-slate-200">
                Categoría de la denuncia
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {REPORT_CATEGORIES.map((cat) => {
                  const selected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      aria-pressed={selected}
                      className={`min-h-[52px] rounded-xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'bg-[#A855F7]/15 border-[#A855F7] text-white'
                          : 'bg-[#0E0D16] border-[#27243D] text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <span className="block text-xs font-bold">{cat.label}</span>
                      <span className="block text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {cat.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Reason */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="report-description-input"
                  className="text-xs font-semibold text-slate-200"
                >
                  Describe qué ocurrió
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {description.length}/1000
                </span>
              </div>
              <textarea
                id="report-description-input"
                rows={3}
                maxLength={1000}
                required
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Explica los hechos o el contexto que debe revisar moderación (mín. 10 caracteres)..."
                className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
              />
            </div>

            {/* Optional evidence */}
            <div className="space-y-1.5">
              <label
                htmlFor="report-evidence-input"
                className="block text-xs font-medium text-slate-300"
              >
                Pruebas o contexto adicional (opcional)
              </label>
              <input
                id="report-evidence-input"
                type="text"
                maxLength={400}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="Ej. Referencia a publicación previa, enlace o detalle relevante..."
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-300"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-3 border-t border-white/10">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 disabled:opacity-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || description.trim().length < 10}
                className="min-h-[44px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-sm font-bold transition-colors"
              >
                {submitting ? 'Enviando...' : 'Enviar denuncia'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
