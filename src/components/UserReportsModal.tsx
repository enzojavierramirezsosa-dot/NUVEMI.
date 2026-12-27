import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  Info,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  DisciplinarySanction,
  ModerationAppeal,
  ModerationReport,
  ReportStatus,
  UserProfile,
} from '../types/zanderhub';
import {
  createAppealDraft,
  getCategoryMeta,
  getEffectiveSanctionStatus,
  getMeasureMeta,
  getStatusMeta,
} from '../utils/moderationLogic';

interface UserReportsModalProps {
  isOpen: boolean;
  profile: UserProfile;
  reports: ModerationReport[];
  sanctions: DisciplinarySanction[];
  appeals: ModerationAppeal[];
  loading: boolean;
  initialTab?: 'reports' | 'sanctions';
  onClose: () => void;
  onSubmitAdditionalInfo: (
    reportId: string,
    additionalInfo: string
  ) => Promise<string | null>;
  onSubmitAppeal: (appeal: ModerationAppeal) => Promise<string | null>;
  onRefresh?: () => void;
}

function formatDateTimeShort(ms: number): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function getStatusToneClass(status: ReportStatus): string {
  switch (status) {
    case 'pending':
      return 'text-amber-300';
    case 'reviewing':
      return 'text-sky-300';
    case 'needs_info':
      return 'text-orange-300';
    case 'resolved':
      return 'text-emerald-400';
    case 'rejected':
      return 'text-slate-400';
  }
}

export const UserReportsModal: React.FC<UserReportsModalProps> = ({
  isOpen,
  profile,
  reports,
  sanctions,
  appeals,
  loading,
  initialTab = 'reports',
  onClose,
  onSubmitAdditionalInfo,
  onSubmitAppeal,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'reports' | 'sanctions'>(initialTab);
  const [infoReplyDrafts, setInfoReplyDrafts] = useState<Record<string, string>>({});
  const [sendingInfoId, setSendingInfoId] = useState<string | null>(null);
  const [infoReplyError, setInfoReplyError] = useState<string | null>(null);

  const [appealingSanctionId, setAppealingSanctionId] = useState<string | null>(null);
  const [appealReasonDraft, setAppealReasonDraft] = useState('');
  const [appealExtraDraft, setAppealExtraDraft] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setInfoReplyError(null);
    setAppealError(null);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSendAdditionalInfo = async (
    e: React.FormEvent,
    reportId: string
  ) => {
    e.preventDefault();
    const text = (infoReplyDrafts[reportId] ?? '').trim();
    if (text.length < 10) {
      setInfoReplyError(
        'Proporciona al menos 10 caracteres con los datos solicitados.'
      );
      return;
    }
    setSendingInfoId(reportId);
    setInfoReplyError(null);
    try {
      const err = await onSubmitAdditionalInfo(reportId, text);
      if (err) {
        setInfoReplyError(err);
        return;
      }
      setInfoReplyDrafts((prev) => ({ ...prev, [reportId]: '' }));
    } finally {
      setSendingInfoId(null);
    }
  };

  const handleSubmitUserAppeal = async (
    e: React.FormEvent,
    sanction: DisciplinarySanction
  ) => {
    e.preventDefault();
    if (!profile.uid || submittingAppeal) return;
    const draft = createAppealDraft(
      {
        sanction,
        appellantId: profile.uid,
        appellantHandle: profile.handle,
        reason: appealReasonDraft,
        additionalInfo: appealExtraDraft,
      },
      appeals
    );
    if (draft.error || !draft.appeal) {
      setAppealError(draft.error || 'No se pudo preparar la apelación.');
      return;
    }
    setSubmittingAppeal(true);
    setAppealError(null);
    try {
      const err = await onSubmitAppeal(draft.appeal);
      if (err) {
        setAppealError(err);
        return;
      }
      setAppealingSanctionId(null);
      setAppealReasonDraft('');
      setAppealExtraDraft('');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Mis denuncias y apelaciones"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0 gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white truncate">
              Mis denuncias y apelaciones
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              Seguimiento de reportes enviados y estado disciplinario de tu cuenta.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="min-h-[36px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-[#A855F7]/50 text-xs font-semibold text-slate-200 disabled:opacity-50"
              >
                {loading ? 'Actualizando...' : 'Actualizar'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-5 pt-3 shrink-0">
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0E0D16] border border-[#27243D]"
            role="tablist"
            aria-label="Secciones personales"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'reports'}
              onClick={() => setTab('reports')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                tab === 'reports'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Mis denuncias ({reports.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'sanctions'}
              onClick={() => setTab('sanctions')}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                tab === 'sanctions'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Sanciones y apelaciones ({sanctions.length})</span>
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          {tab === 'reports' && (
            <>
              {reports.length === 0 ? (
                <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-8 text-center space-y-2">
                  <ShieldCheck className="w-8 h-8 text-[#C084FC] mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    No has enviado denuncias todavía
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Si ves contenido que infringe las normas, puedes reportarlo desde el menú de cualquier publicación o comentario.
                  </p>
                </div>
              ) : (
                reports.map((rep) => {
                  const cat = getCategoryMeta(rep.category);
                  const statusMeta = getStatusMeta(rep.status);
                  const targetLabel =
                    rep.targetType === 'post'
                      ? 'Publicación'
                      : rep.targetType === 'comment'
                      ? 'Comentario'
                      : 'Cuenta';

                  return (
                    <div
                      key={rep.id}
                      className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span className="font-mono tabular-nums font-bold text-[#C084FC]">
                              {rep.caseCode}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-semibold text-white">
                              {cat.label}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-400">
                              {targetLabel} de {rep.targetHandle}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            Enviada el {formatDateTimeShort(rep.createdAtMs)}
                          </p>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold ${getStatusToneClass(
                            rep.status
                          )}`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{statusMeta.label}</span>
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 bg-[#151422] border border-white/8 rounded-lg px-3 py-2 leading-relaxed">
                        {rep.targetPreview}
                      </p>

                      {rep.publicResolutionSummary && (
                        <p className="text-xs text-slate-200 flex items-start gap-2">
                          <Info className="w-3.5 h-3.5 text-[#C084FC] shrink-0 mt-0.5" />
                          <span>{rep.publicResolutionSummary}</span>
                        </p>
                      )}

                      {rep.status === 'needs_info' && (
                        <form
                          onSubmit={(e) => handleSendAdditionalInfo(e, rep.id)}
                          className="rounded-lg bg-[#151422] border border-orange-400/35 p-3 space-y-2"
                        >
                          <p className="text-xs font-semibold text-orange-300">
                            Solicitud de información adicional:
                          </p>
                          <p className="text-xs text-slate-200">
                            {rep.infoRequestMessage ||
                              'Por favor aporta más detalles para continuar evaluando este caso.'}
                          </p>
                          <textarea
                            rows={2}
                            maxLength={600}
                            value={infoReplyDrafts[rep.id] ?? ''}
                            onChange={(e) =>
                              setInfoReplyDrafts((prev) => ({
                                ...prev,
                                [rep.id]: e.target.value,
                              }))
                            }
                            placeholder="Escribe los datos adicionales solicitados..."
                            className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
                          />
                          {infoReplyError && (
                            <p className="text-xs text-rose-400" role="alert">
                              {infoReplyError}
                            </p>
                          )}
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={sendingInfoId === rep.id}
                              className="min-h-[36px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold"
                            >
                              {sendingInfoId === rep.id
                                ? 'Enviando...'
                                : 'Enviar información'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'sanctions' && (
            <>
              {sanctions.length === 0 ? (
                <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-8 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    Cuenta al corriente — sin medidas disciplinarias
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Tu cuenta no tiene advertencias, restricciones ni suspensiones registradas.
                  </p>
                </div>
              ) : (
                sanctions.map((sanction) => {
                  const measureMeta = getMeasureMeta(sanction.measure);
                  const effStatus = getEffectiveSanctionStatus(sanction);
                  const existingAppeal = appeals.find(
                    (a) => a.sanctionId === sanction.id
                  );
                  const isAppealOpen = appealingSanctionId === sanction.id;

                  return (
                    <div
                      key={sanction.id}
                      className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 text-xs flex-wrap">
                            <span className="font-mono tabular-nums font-bold text-[#C084FC]">
                              {sanction.caseCode}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-bold text-white">
                              {measureMeta.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            Emitida: {formatDateTimeShort(sanction.createdAtMs)}
                            {sanction.expiresAtMs && (
                              <>
                                {' · '}Vence: {formatDateTimeShort(sanction.expiresAtMs)}
                              </>
                            )}
                          </p>
                        </div>

                        <span
                          className={`text-xs font-bold shrink-0 ${
                            effStatus === 'overturned'
                              ? 'text-emerald-400'
                              : effStatus === 'expired'
                              ? 'text-slate-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {effStatus === 'overturned'
                            ? 'Revocada por apelación'
                            : effStatus === 'expired'
                            ? 'Expirada'
                            : 'Medida activa'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-200 bg-[#151422] border border-white/8 rounded-lg px-3 py-2 leading-relaxed">
                        <span className="text-slate-400">Motivo registrado: </span>
                        {sanction.reason}
                      </p>

                      {existingAppeal ? (
                        <div className="rounded-lg bg-[#151422] border border-[#2E2A48] p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              Apelación enviada (
                              {formatDateTimeShort(existingAppeal.createdAtMs)})
                            </span>
                            <span
                              className={`font-bold ${
                                existingAppeal.status === 'approved'
                                  ? 'text-emerald-400'
                                  : existingAppeal.status === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-300'
                              }`}
                            >
                              {existingAppeal.status === 'approved'
                                ? 'Aceptada'
                                : existingAppeal.status === 'rejected'
                                ? 'Rechazada'
                                : 'En evaluación'}
                            </span>
                          </div>
                          <p className="text-slate-300">{existingAppeal.reason}</p>
                          {existingAppeal.resolutionNote && (
                            <p className="text-slate-200 pt-1 border-t border-white/10">
                              <span className="text-[#C084FC] font-semibold">
                                Resolución:{' '}
                              </span>
                              {existingAppeal.resolutionNote}
                            </p>
                          )}
                        </div>
                      ) : (
                        effStatus !== 'overturned' && (
                          <div>
                            {!isAppealOpen ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setAppealingSanctionId(sanction.id);
                                  setAppealReasonDraft('');
                                  setAppealExtraDraft('');
                                  setAppealError(null);
                                }}
                                className="min-h-[38px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-slate-100 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <Scale className="w-3.5 h-3.5" />
                                <span>Apelar decisión</span>
                              </button>
                            ) : (
                              <form
                                onSubmit={(e) => handleSubmitUserAppeal(e, sanction)}
                                className="rounded-lg bg-[#151422] border border-[#A855F7]/40 p-3.5 space-y-2.5"
                              >
                                <p className="text-xs font-bold text-white">
                                  Solicitar revisión de {sanction.caseCode}
                                </p>
                                <textarea
                                  rows={3}
                                  maxLength={1000}
                                  required
                                  value={appealReasonDraft}
                                  onChange={(e) => setAppealReasonDraft(e.target.value)}
                                  placeholder="Explica por qué consideras que la decisión debe revisarse (mín. 15 caracteres)..."
                                  className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
                                />
                                <input
                                  type="text"
                                  maxLength={500}
                                  value={appealExtraDraft}
                                  onChange={(e) => setAppealExtraDraft(e.target.value)}
                                  placeholder="Información adicional (opcional)..."
                                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                                />
                                {appealError && (
                                  <p className="text-xs text-rose-400" role="alert">
                                    {appealError}
                                  </p>
                                )}
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={submittingAppeal}
                                    onClick={() => setAppealingSanctionId(null)}
                                    className="min-h-[36px] px-3 rounded-xl text-xs font-semibold text-slate-300 hover:bg-white/5"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={submittingAppeal}
                                    className="min-h-[36px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold"
                                  >
                                    {submittingAppeal ? 'Enviando...' : 'Enviar apelación'}
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
