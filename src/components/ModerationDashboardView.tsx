import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  Flag,
  Gavel,
  History,
  Info,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  DisciplinaryMeasure,
  DisciplinarySanction,
  ModerationAppeal,
  ModerationAuditEntry,
  ModerationReport,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  UserProfile,
} from '../types/zanderhub';
import {
  canModeratorResolveAppeal,
  computeModerationMetrics,
  createAppealDraft,
  DISCIPLINARY_MEASURES,
  evaluateAbuseAndDuplicates,
  filterModerationReports,
  getCategoryMeta,
  getEffectiveSanctionStatus,
  getMeasureMeta,
  getStatusMeta,
  type ModerationDateRange,
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  SDM_PRINCIPLES,
} from '../utils/moderationLogic';
import { isCreatorAccount } from '../utils/zanderLogic';
import { VerifiedBadge } from './MangaArtwork';

interface ModerationDashboardViewProps {
  profile: UserProfile;
  loading: boolean;
  myReports: ModerationReport[];
  mySanctions: DisciplinarySanction[];
  myAppeals: ModerationAppeal[];
  adminReports: ModerationReport[];
  adminSanctions: DisciplinarySanction[];
  adminAppeals: ModerationAppeal[];
  adminAudit: ModerationAuditEntry[];
  onSubmitAdditionalInfo: (
    reportId: string,
    additionalInfo: string
  ) => Promise<string | null>;
  onSaveReportDecision: (params: {
    report: ModerationReport;
    nextStatus: ReportStatus;
    nextPriority: ReportPriority;
    measure: DisciplinaryMeasure;
    durationHours?: number;
    infoRequestMessage?: string;
    decisionNote?: string;
    flaggedAbuse?: boolean;
  }) => Promise<string | null>;
  onSubmitAppeal: (appeal: ModerationAppeal) => Promise<string | null>;
  onResolveAppeal: (params: {
    appeal: ModerationAppeal;
    decision: 'approved' | 'rejected';
    resolutionNote: string;
  }) => Promise<string | null>;
  onRefreshData?: () => void;
  controlledAdminTab?: 'inbox' | 'appeals' | 'audit' | 'personal';
  onSelectAdminTab?: (tab: 'inbox' | 'appeals' | 'audit' | 'personal') => void;
  hideAdminTabs?: boolean;
  isAuthorizedModerator?: boolean;
}

type AdminSectionTab = 'inbox' | 'appeals' | 'audit' | 'personal';
type UserSectionTab = 'my-reports' | 'my-sanctions';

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

function getPriorityLabel(priority: ReportPriority): {
  label: string;
  tone: string;
} {
  switch (priority) {
    case 'urgent':
      return { label: 'Urgente', tone: 'text-rose-400' };
    case 'high':
      return { label: 'Alta', tone: 'text-amber-300' };
    case 'medium':
      return { label: 'Media', tone: 'text-sky-300' };
    case 'low':
      return { label: 'Baja', tone: 'text-slate-400' };
  }
}

export const ModerationDashboardView: React.FC<ModerationDashboardViewProps> = ({
  profile,
  loading,
  myReports,
  mySanctions,
  myAppeals,
  adminReports,
  adminSanctions,
  adminAppeals,
  adminAudit,
  onSubmitAdditionalInfo,
  onSaveReportDecision,
  onSubmitAppeal,
  onResolveAppeal,
  onRefreshData,
  controlledAdminTab,
  onSelectAdminTab,
  hideAdminTabs = false,
  isAuthorizedModerator,
}) => {
  const isCreator = isCreatorAccount(profile.email);
  const isAdmin = isAuthorizedModerator ?? isCreator;
  const [internalAdminTab, setInternalAdminTab] = useState<AdminSectionTab>(
    isAdmin ? 'inbox' : 'personal'
  );
  const adminTab = controlledAdminTab ?? internalAdminTab;
  const setAdminTab = (next: AdminSectionTab) => {
    setInternalAdminTab(next);
    onSelectAdminTab?.(next);
  };
  const [userTab, setUserTab] = useState<UserSectionTab>('my-reports');

  // Admin filters
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ReportCategory | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<ReportPriority | 'all'>('all');
  const [dateFilter, setDateFilter] = useState<ModerationDateRange>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  // Admin decision form state
  const [draftStatus, setDraftStatus] = useState<ReportStatus>('reviewing');
  const [draftPriority, setDraftPriority] = useState<ReportPriority>('medium');
  const [draftMeasure, setDraftMeasure] = useState<DisciplinaryMeasure>('none');
  const [draftDurationHours, setDraftDurationHours] = useState<number>(24);
  const [draftInfoRequest, setDraftInfoRequest] = useState('');
  const [draftDecisionNote, setDraftDecisionNote] = useState('');
  const [draftFlaggedAbuse, setDraftFlaggedAbuse] = useState(false);
  const [savingDecision, setSavingDecision] = useState(false);
  const [decisionFeedback, setDecisionFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Admin appeal resolution state
  const [appealResolutionNotes, setAppealResolutionNotes] = useState<
    Record<string, string>
  >({});
  const [resolvingAppealId, setResolvingAppealId] = useState<string | null>(null);
  const [appealAdminError, setAppealAdminError] = useState<string | null>(null);

  // User additional info response state
  const [infoReplyDrafts, setInfoReplyDrafts] = useState<Record<string, string>>({});
  const [sendingInfoId, setSendingInfoId] = useState<string | null>(null);
  const [infoReplyError, setInfoReplyError] = useState<string | null>(null);

  // User appeal form state
  const [appealingSanctionId, setAppealingSanctionId] = useState<string | null>(null);
  const [appealReasonDraft, setAppealReasonDraft] = useState('');
  const [appealExtraDraft, setAppealExtraDraft] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);

  useEffect(() => {
    setInternalAdminTab(isAdmin ? 'inbox' : 'personal');
  }, [isAdmin]);

  const metrics = useMemo(
    () => computeModerationMetrics(adminReports, adminAppeals),
    [adminReports, adminAppeals]
  );

  const abuseSignals = useMemo(
    () => evaluateAbuseAndDuplicates(adminReports),
    [adminReports]
  );

  const filteredAdminReports = useMemo(
    () =>
      filterModerationReports(adminReports, {
        status: statusFilter,
        category: categoryFilter,
        priority: priorityFilter,
        dateRange: dateFilter,
        searchQuery,
      }),
    [adminReports, statusFilter, categoryFilter, priorityFilter, dateFilter, searchQuery]
  );

  const selectedReport = useMemo(() => {
    if (filteredAdminReports.length === 0) return null;
    return (
      filteredAdminReports.find((r) => r.id === selectedReportId) ??
      filteredAdminReports[0]
    );
  }, [filteredAdminReports, selectedReportId]);

  useEffect(() => {
    if (!selectedReport) return;
    setDraftStatus(selectedReport.status);
    setDraftPriority(selectedReport.priority);
    setDraftMeasure(selectedReport.decisionMeasure ?? 'none');
    setDraftDurationHours(24);
    setDraftInfoRequest(selectedReport.infoRequestMessage ?? '');
    setDraftDecisionNote(selectedReport.decisionNote ?? '');
    setDraftFlaggedAbuse(Boolean(selectedReport.flaggedAbuse));
    setDecisionFeedback(null);
  }, [selectedReport?.id]);

  const selectedTargetSanctions = useMemo(() => {
    if (!selectedReport) return [];
    return adminSanctions.filter((s) => s.targetUid === selectedReport.targetUid);
  }, [adminSanctions, selectedReport]);

  const handleSaveDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport || savingDecision) return;
    if (draftStatus === 'needs_info' && draftInfoRequest.trim().length < 5) {
      setDecisionFeedback({
        type: 'err',
        text: 'Especifica qué información adicional necesitas del denunciante.',
      });
      return;
    }
    setSavingDecision(true);
    setDecisionFeedback(null);
    try {
      const err = await onSaveReportDecision({
        report: selectedReport,
        nextStatus: draftStatus,
        nextPriority: draftPriority,
        measure: draftMeasure,
        durationHours:
          draftMeasure === 'temp_restriction' ||
          draftMeasure === 'temp_suspension'
            ? draftDurationHours
            : undefined,
        infoRequestMessage:
          draftStatus === 'needs_info' ? draftInfoRequest.trim() : undefined,
        decisionNote: draftDecisionNote.trim() || undefined,
        flaggedAbuse: draftFlaggedAbuse,
      });
      if (err) {
        setDecisionFeedback({ type: 'err', text: err });
      } else {
        setDecisionFeedback({
          type: 'ok',
          text: `Decisión guardada y registrada en auditoría para ${selectedReport.caseCode}.`,
        });
      }
    } finally {
      setSavingDecision(false);
    }
  };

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
      myAppeals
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

  const handleResolveAppealClick = async (
    appeal: ModerationAppeal,
    decision: 'approved' | 'rejected'
  ) => {
    const check = canModeratorResolveAppeal(appeal, profile.uid, isCreator);
    if (!check.allowed) {
      setAppealAdminError(
        check.reason || 'Otro moderador debe resolver esta apelación.'
      );
      return;
    }
    const note = (appealResolutionNotes[appeal.id] ?? '').trim();
    if (note.length < 8) {
      setAppealAdminError(
        'Escribe una resolución clara (mínimo 8 caracteres) para registrar la trazabilidad.'
      );
      return;
    }
    setResolvingAppealId(appeal.id);
    setAppealAdminError(null);
    try {
      const err = await onResolveAppeal({
        appeal,
        decision,
        resolutionNote: note,
      });
      if (err) {
        setAppealAdminError(err);
        return;
      }
      setAppealResolutionNotes((prev) => ({ ...prev, [appeal.id]: '' }));
    } finally {
      setResolvingAppealId(null);
    }
  };

  const renderUserSection = () => (
    <div className="space-y-4">
      <div
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#151422] border border-[#27243D]"
        role="tablist"
        aria-label="Secciones de denuncias y apelaciones"
      >
        <button
          type="button"
          role="tab"
          aria-selected={userTab === 'my-reports'}
          onClick={() => setUserTab('my-reports')}
          className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            userTab === 'my-reports'
              ? 'bg-[#7C3AED] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          <span>Mis denuncias ({myReports.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={userTab === 'my-sanctions'}
          onClick={() => setUserTab('my-sanctions')}
          className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            userTab === 'my-sanctions'
              ? 'bg-[#7C3AED] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>Sanciones y apelaciones ({mySanctions.length})</span>
        </button>
      </div>

      {userTab === 'my-reports' && (
        <section
          aria-label="Historial de mis denuncias enviadas"
          className="rounded-2xl bg-[#151422] border border-[#27243D] divide-y divide-white/8 overflow-hidden"
        >
          {myReports.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-[#C084FC] mx-auto" />
              <p className="text-sm font-semibold text-white">
                No has enviado denuncias todavía
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Si detectas acoso, spam, suplantación o contenido que infrinja las normas, puedes denunciarlo desde el menú de cualquier publicación o comentario.
              </p>
            </div>
          ) : (
            myReports.map((rep) => {
              const cat = getCategoryMeta(rep.category);
              const statusMeta = getStatusMeta(rep.status);
              const targetLabel =
                rep.targetType === 'post'
                  ? 'Publicación'
                  : rep.targetType === 'comment'
                  ? 'Comentario'
                  : 'Cuenta';

              return (
                <div key={rep.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap text-xs">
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
                      <p className="text-xs text-slate-400 tabular-nums">
                        Enviada el {formatDateTimeShort(rep.createdAtMs)}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold ${getStatusToneClass(
                          rep.status
                        )}`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>{statusMeta.label}</span>
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {statusMeta.description}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 bg-[#0E0D16] border border-[#27243D] rounded-xl px-3.5 py-2.5 leading-relaxed">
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
                      className="rounded-xl bg-[#0E0D16] border border-orange-400/35 p-3.5 space-y-2.5"
                    >
                      <p className="text-xs font-semibold text-orange-300">
                        Solicitud de información adicional de moderación:
                      </p>
                      <p className="text-xs text-slate-200">
                        {rep.infoRequestMessage ||
                          'Por favor aporta más detalles o contexto para continuar evaluando este caso.'}
                      </p>
                      <label htmlFor={`extra-info-${rep.id}`} className="sr-only">
                        Información adicional para {rep.caseCode}
                      </label>
                      <textarea
                        id={`extra-info-${rep.id}`}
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
                        className="w-full rounded-xl bg-[#151422] border border-[#2E2A48] p-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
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
                          className="min-h-[38px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold"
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
        </section>
      )}

      {userTab === 'my-sanctions' && (
        <section
          aria-label="Estado disciplinario y apelaciones de mi cuenta"
          className="space-y-4"
        >
          <div className="rounded-2xl bg-[#151422] border border-[#27243D] divide-y divide-white/8 overflow-hidden">
            {mySanctions.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm font-semibold text-white">
                  Cuenta al corriente — sin medidas disciplinarias
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Tu cuenta no tiene advertencias, restricciones ni suspensiones registradas.
                </p>
              </div>
            ) : (
              mySanctions.map((sanction) => {
                const measureMeta = getMeasureMeta(sanction.measure);
                const effStatus = getEffectiveSanctionStatus(sanction);
                const existingAppeal = myAppeals.find(
                  (a) => a.sanctionId === sanction.id
                );
                const isAppealOpen = appealingSanctionId === sanction.id;

                return (
                  <div key={sanction.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="space-y-1 min-w-0">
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
                        <p className="text-xs text-slate-400 tabular-nums">
                          Emitida: {formatDateTimeShort(sanction.createdAtMs)}
                          {sanction.expiresAtMs && (
                            <>
                              {' · '}Vence:{' '}
                              {formatDateTimeShort(sanction.expiresAtMs)}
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

                    <p className="text-xs text-slate-200 bg-[#0E0D16] border border-[#27243D] rounded-xl px-3.5 py-2.5 leading-relaxed">
                      <span className="text-slate-400">Motivo registrado: </span>
                      {sanction.reason}
                    </p>

                    {existingAppeal ? (
                      <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-1.5 text-xs">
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
                              className="min-h-[40px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-slate-100 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Scale className="w-3.5 h-3.5" />
                              <span>Apelar decisión</span>
                            </button>
                          ) : (
                            <form
                              onSubmit={(e) => handleSubmitUserAppeal(e, sanction)}
                              className="rounded-xl bg-[#0E0D16] border border-[#A855F7]/40 p-4 space-y-3"
                            >
                              <p className="text-xs font-bold text-white">
                                Solicitar revisión de {sanction.caseCode}
                              </p>
                              <div>
                                <label
                                  htmlFor={`appeal-reason-${sanction.id}`}
                                  className="block text-xs text-slate-300 mb-1"
                                >
                                  Motivos de la apelación (mín. 15 caracteres)
                                </label>
                                <textarea
                                  id={`appeal-reason-${sanction.id}`}
                                  rows={3}
                                  maxLength={1000}
                                  required
                                  value={appealReasonDraft}
                                  onChange={(e) => setAppealReasonDraft(e.target.value)}
                                  placeholder="Explica por qué consideras que la decisión debe revisarse..."
                                  className="w-full rounded-xl bg-[#151422] border border-[#2E2A48] p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`appeal-extra-${sanction.id}`}
                                  className="block text-xs text-slate-300 mb-1"
                                >
                                  Información adicional (opcional)
                                </label>
                                <input
                                  id={`appeal-extra-${sanction.id}`}
                                  type="text"
                                  maxLength={500}
                                  value={appealExtraDraft}
                                  onChange={(e) => setAppealExtraDraft(e.target.value)}
                                  placeholder="Contexto, capturas o aclaraciones..."
                                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#151422] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                                />
                              </div>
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
                                  className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-white/5"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="submit"
                                  disabled={submittingAppeal}
                                  className="min-h-[38px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold"
                                >
                                  {submittingAppeal
                                    ? 'Enviando...'
                                    : 'Enviar apelación'}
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
          </div>
        </section>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#C084FC]" />
            <span>
              {isAdmin
                ? 'Panel de Moderación · Nuvemi SDM'
                : 'Denuncias y Apelaciones · Nuvemi'}
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {isAdmin
              ? 'Sistema independiente de denuncias, investigación imparcial, medidas proporcionales, apelaciones y auditoría.'
              : 'Consulta el estado de tus denuncias, aporta datos adicionales o apela una medida disciplinaria.'}
          </p>
        </div>

        {onRefreshData && (
          <button
            type="button"
            onClick={onRefreshData}
            disabled={loading}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#151422] border border-[#27243D] hover:border-[#A855F7]/50 text-xs font-semibold text-slate-200 transition-colors"
          >
            {loading ? 'Actualizando...' : 'Actualizar datos'}
          </button>
        )}
      </div>

      {/* Three Core SDM Principles */}
      <section
        aria-label="Principios fundamentales de moderación"
        className="rounded-2xl bg-[#151422] border border-[#27243D] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/8"
      >
        {SDM_PRINCIPLES.map((p) => (
          <div key={p.id} className="p-4 space-y-1">
            <p className="text-xs font-bold text-[#C084FC]">{p.title}</p>
            <p className="text-xs text-slate-300 leading-relaxed">{p.detail}</p>
          </div>
        ))}
      </section>

      {!isAdmin ? (
        renderUserSection()
      ) : (
        <div className="space-y-4">
          {/* Admin KPI Strip */}
          <section
            aria-label="Indicadores de moderación"
            className="rounded-2xl bg-[#151422] border border-[#27243D] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-white/8"
          >
            {[
              { label: 'Total recibidas', value: metrics.total, tone: 'text-white' },
              { label: 'Pendientes', value: metrics.pending, tone: 'text-amber-300' },
              { label: 'En revisión', value: metrics.reviewing, tone: 'text-sky-300' },
              { label: 'Requiere info', value: metrics.needsInfo, tone: 'text-orange-300' },
              { label: 'Resueltas', value: metrics.resolved, tone: 'text-emerald-400' },
              { label: 'Rechazadas', value: metrics.rejected, tone: 'text-slate-400' },
              { label: 'Apelaciones', value: metrics.pendingAppeals, tone: 'text-[#C084FC]' },
            ].map((kpi) => (
              <div key={kpi.label} className="px-3.5 py-3 text-center">
                <span
                  className={`block text-xl font-bold font-mono tabular-nums ${kpi.tone}`}
                >
                  {kpi.value}
                </span>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {kpi.label}
                </span>
              </div>
            ))}
          </section>

          {/* Admin Section Tabs */}
          {!hideAdminTabs && (
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[#151422] border border-[#27243D]"
              role="tablist"
              aria-label="Secciones del panel de moderación"
            >
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'inbox'}
                onClick={() => setAdminTab('inbox')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  adminTab === 'inbox'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Bandeja de casos ({adminReports.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'appeals'}
                onClick={() => setAdminTab('appeals')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  adminTab === 'appeals'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Apelaciones ({metrics.pendingAppeals})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'audit'}
                onClick={() => setAdminTab('audit')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  adminTab === 'audit'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Auditoría ({adminAudit.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === 'personal'}
                onClick={() => setAdminTab('personal')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  adminTab === 'personal'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Mi actividad</span>
              </button>
            </div>
          )}

          {/* 1. Bandeja de casos */}
          {adminTab === 'inbox' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="rounded-2xl bg-[#151422] border border-[#27243D] p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      statusFilter === 'all'
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[#0E0D16] text-slate-300 hover:text-white'
                    }`}
                  >
                    Todos
                  </button>
                  {REPORT_STATUSES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                        statusFilter === st.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-[#0E0D16] text-slate-300 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <label htmlFor="mod-search-input" className="sr-only">
                      Buscar por código, @usuario o contenido
                    </label>
                    <input
                      id="mod-search-input"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar #SDM, @usuario o texto..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                    />
                  </div>

                  <div>
                    <label htmlFor="mod-category-filter" className="sr-only">
                      Filtrar por categoría
                    </label>
                    <select
                      id="mod-category-filter"
                      value={categoryFilter}
                      onChange={(e) =>
                        setCategoryFilter(e.target.value as ReportCategory | 'all')
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                    >
                      <option value="all">Todas las categorías</option>
                      {REPORT_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mod-priority-filter" className="sr-only">
                      Filtrar por prioridad
                    </label>
                    <select
                      id="mod-priority-filter"
                      value={priorityFilter}
                      onChange={(e) =>
                        setPriorityFilter(e.target.value as ReportPriority | 'all')
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                    >
                      <option value="all">Todas las prioridades</option>
                      <option value="urgent">Prioridad urgente</option>
                      <option value="high">Prioridad alta</option>
                      <option value="medium">Prioridad media</option>
                      <option value="low">Prioridad baja</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mod-date-filter" className="sr-only">
                      Filtrar por fecha
                    </label>
                    <select
                      id="mod-date-filter"
                      value={dateFilter}
                      onChange={(e) =>
                        setDateFilter(e.target.value as ModerationDateRange)
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                    >
                      <option value="all">Cualquier fecha</option>
                      <option value="24h">Últimas 24 horas</option>
                      <option value="7d">Últimos 7 días</option>
                      <option value="30d">Últimos 30 días</option>
                    </select>
                  </div>
                </div>
              </div>

              {filteredAdminReports.length === 0 ? (
                <div className="rounded-2xl bg-[#151422] border border-[#27243D] p-10 text-center space-y-2">
                  <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    No hay denuncias que coincidan con estos filtros
                  </p>
                  <p className="text-xs text-slate-400">
                    Cuando los usuarios reporten publicaciones, comentarios o cuentas, aparecerán aquí para revisión imparcial.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 items-start">
                  {/* Left: Case Inbox Table */}
                  <section
                    aria-label="Bandeja de casos de moderación"
                    className="rounded-2xl bg-[#151422] border border-[#27243D] overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between text-xs">
                      <span className="font-bold text-white">
                        Bandeja de casos ({filteredAdminReports.length})
                      </span>
                      <span className="text-slate-400">
                        Ordenado por urgencia y fecha
                      </span>
                    </div>

                    <div className="divide-y divide-white/8">
                      {filteredAdminReports.map((rep) => {
                        const isSelected = selectedReport?.id === rep.id;
                        const cat = getCategoryMeta(rep.category);
                        const statusMeta = getStatusMeta(rep.status);
                        const prio = getPriorityLabel(rep.priority);
                        const targetKey = `${rep.targetType}:${rep.targetId}`;
                        const dupCount = abuseSignals.targetReportCounts[targetKey] ?? 1;
                        const isCoordinated =
                          abuseSignals.coordinatedTargetKeys.includes(targetKey);

                        return (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => setSelectedReportId(rep.id)}
                            aria-current={isSelected ? 'true' : undefined}
                            className={`w-full text-left px-4 py-3.5 transition-colors flex flex-col gap-1.5 ${
                              isSelected
                                ? 'bg-[#1A182B]'
                                : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono tabular-nums font-bold text-[#C084FC] shrink-0">
                                  {rep.caseCode}
                                </span>
                                <span className="font-semibold text-white truncate">
                                  {cat.label}
                                </span>
                              </div>
                              <span
                                className={`font-semibold shrink-0 ${getStatusToneClass(
                                  rep.status
                                )}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                <span className="truncate text-slate-300">
                                  {rep.targetHandle}
                                </span>
                                <VerifiedBadge tier={rep.targetVerifiedTier} size="sm" />
                                <span aria-hidden="true">·</span>
                                <span className={prio.tone}>{prio.label}</span>
                                {dupCount > 1 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-300 tabular-nums">
                                      {dupCount} reportes
                                    </span>
                                  </>
                                )}
                                {isCoordinated && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-rose-400 font-semibold">
                                      Pico coordinado
                                    </span>
                                  </>
                                )}
                              </span>
                              <span className="tabular-nums shrink-0">
                                {formatDateTimeShort(rep.createdAtMs)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Right: Case Investigation & Enforcement Inspector */}
                  {selectedReport && (
                    <section
                      aria-label={`Detalle del caso ${selectedReport.caseCode}`}
                      className="rounded-2xl bg-[#151422] border border-[#27243D] p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-white/8 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums text-xs font-bold text-[#C084FC]">
                              {selectedReport.caseCode}
                            </span>
                            <span className="text-xs text-slate-400">
                              ·{' '}
                              {selectedReport.targetType === 'post'
                                ? 'Publicación'
                                : selectedReport.targetType === 'comment'
                                ? 'Comentario'
                                : 'Cuenta'}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-white mt-0.5">
                            {getCategoryMeta(selectedReport.category).label}
                          </h3>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            Recibida el {formatDateTimeShort(selectedReport.createdAtMs)}
                          </p>
                        </div>

                        <span
                          className={`text-xs font-bold ${getStatusToneClass(
                            selectedReport.status
                          )}`}
                        >
                          {getStatusMeta(selectedReport.status).label}
                        </span>
                      </div>

                      {/* Reported User Profile + Impartiality Notice */}
                      <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-slate-400 font-medium">
                            Usuario denunciado
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white">
                              {selectedReport.targetAuthorName}
                            </span>
                            <VerifiedBadge
                              tier={selectedReport.targetVerifiedTier}
                              size="sm"
                            />
                            <span className="text-[#C084FC]">
                              {selectedReport.targetHandle}
                            </span>
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Evaluación imparcial: la insignia de verificación (
                          {selectedReport.targetVerifiedTier === 'none'
                            ? 'Estándar'
                            : selectedReport.targetVerifiedTier}
                          ) no otorga inmunidad ni trato preferencial.
                        </p>

                        <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            Historial disciplinario previo
                          </span>
                          <span className="font-mono tabular-nums font-bold text-white">
                            {selectedTargetSanctions.length}{' '}
                            {selectedTargetSanctions.length === 1
                              ? 'medida'
                              : 'medidas'}
                          </span>
                        </div>
                        {selectedTargetSanctions.length > 0 && (
                          <ul className="space-y-1 pt-1 text-[11px] text-slate-300">
                            {selectedTargetSanctions.slice(0, 3).map((s) => (
                              <li
                                key={s.id}
                                className="flex items-center justify-between gap-2"
                              >
                                <span>
                                  {s.caseCode} · {getMeasureMeta(s.measure).label}
                                </span>
                                <span className="text-slate-400">
                                  {getEffectiveSanctionStatus(s)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Content & Evidence */}
                      <div className="space-y-2 text-xs">
                        <p className="font-semibold text-slate-200">
                          Contenido y pruebas adjuntas
                        </p>
                        <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3 space-y-2">
                          <p className="text-slate-200 leading-relaxed">
                            {selectedReport.targetPreview}
                          </p>
                          <div className="pt-2 border-t border-white/8 space-y-1">
                            <p className="text-[11px] text-slate-400">
                              Motivo reportado por{' '}
                              <span className="text-slate-200 font-medium">
                                {selectedReport.reporterHandle}
                              </span>{' '}
                              (confidencial):
                            </p>
                            <p className="text-slate-200 leading-relaxed">
                              {selectedReport.description}
                            </p>
                            {selectedReport.evidenceNote && (
                              <p className="text-[11px] text-amber-200">
                                Evidencia: {selectedReport.evidenceNote}
                              </p>
                            )}
                            {selectedReport.additionalInfoResponse && (
                              <div className="mt-2 pt-2 border-t border-white/10">
                                <p className="text-[11px] font-semibold text-sky-300">
                                  Respuesta del denunciante:
                                </p>
                                <p className="text-slate-200">
                                  {selectedReport.additionalInfoResponse}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {abuseSignals.highFrequencyReporters.includes(
                          selectedReport.reporterId
                        ) && (
                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-start gap-2 text-xs text-amber-200">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>
                              Alerta anti-abuso: este denunciante acumula múltiples reportes rechazados anteriormente. Revisa el contexto antes de decidir.
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Moderator Decision Form */}
                      <form
                        onSubmit={handleSaveDecisionSubmit}
                        className="space-y-3 pt-2 border-t border-white/10"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white inline-flex items-center gap-1.5">
                            <Gavel className="w-3.5 h-3.5 text-[#C084FC]" />
                            Evaluación y resolución
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Moderador: {profile.handle}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor="mod-draft-status"
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Estado del caso
                            </label>
                            <select
                              id="mod-draft-status"
                              value={draftStatus}
                              onChange={(e) =>
                                setDraftStatus(e.target.value as ReportStatus)
                              }
                              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                            >
                              {REPORT_STATUSES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="mod-draft-priority"
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Prioridad
                            </label>
                            <select
                              id="mod-draft-priority"
                              value={draftPriority}
                              onChange={(e) =>
                                setDraftPriority(e.target.value as ReportPriority)
                              }
                              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                            >
                              <option value="urgent">Urgente (riesgo grave)</option>
                              <option value="high">Alta</option>
                              <option value="medium">Media</option>
                              <option value="low">Baja</option>
                            </select>
                          </div>
                        </div>

                        {draftStatus === 'needs_info' && (
                          <div>
                            <label
                              htmlFor="mod-info-request"
                              className="block text-[11px] font-medium text-orange-300 mb-1"
                            >
                              Información adicional solicitada al denunciante
                            </label>
                            <input
                              id="mod-info-request"
                              type="text"
                              maxLength={400}
                              value={draftInfoRequest}
                              onChange={(e) => setDraftInfoRequest(e.target.value)}
                              placeholder="Ej. Indica la fecha aproximada o adjunta referencia adicional..."
                              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-orange-400/40 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                            />
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="mod-draft-measure"
                            className="block text-[11px] font-medium text-slate-300 mb-1"
                          >
                            Medida disciplinaria (escala proporcional)
                          </label>
                          <select
                            id="mod-draft-measure"
                            value={draftMeasure}
                            onChange={(e) =>
                              setDraftMeasure(e.target.value as DisciplinaryMeasure)
                            }
                            className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                          >
                            {DISCIPLINARY_MEASURES.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label} — {m.application}
                              </option>
                            ))}
                          </select>
                        </div>

                        {(draftMeasure === 'temp_restriction' ||
                          draftMeasure === 'temp_suspension') && (
                          <div>
                            <label
                              htmlFor="mod-draft-duration"
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Duración de la medida temporal
                            </label>
                            <select
                              id="mod-draft-duration"
                              value={draftDurationHours}
                              onChange={(e) =>
                                setDraftDurationHours(Number(e.target.value))
                              }
                              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                            >
                              <option value={24}>24 horas</option>
                              <option value={72}>72 horas (3 días)</option>
                              <option value={168}>7 días</option>
                              <option value={720}>30 días</option>
                            </select>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="mod-decision-note"
                            className="block text-[11px] font-medium text-slate-300 mb-1"
                          >
                            Justificación y registro de la decisión
                          </label>
                          <textarea
                            id="mod-decision-note"
                            rows={2}
                            maxLength={600}
                            value={draftDecisionNote}
                            onChange={(e) => setDraftDecisionNote(e.target.value)}
                            placeholder="Documenta las pruebas evaluadas y el motivo de la decisión..."
                            className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
                          />
                        </div>

                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draftFlaggedAbuse}
                            onChange={(e) => setDraftFlaggedAbuse(e.target.checked)}
                            className="rounded border-[#2E2A48] bg-[#0E0D16] text-[#C084FC] focus:ring-[#A855F7]"
                          />
                          <span>
                            Marcar como posible abuso deliberado del sistema de denuncias
                          </span>
                        </label>

                        {decisionFeedback && (
                          <p
                            role="status"
                            className={`text-xs ${
                              decisionFeedback.type === 'ok'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {decisionFeedback.text}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={savingDecision}
                          className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold transition-colors"
                        >
                          {savingDecision
                            ? 'Guardando decisión...'
                            : 'Guardar decisión y registrar auditoría'}
                        </button>
                      </form>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. Apelaciones Tab */}
          {adminTab === 'appeals' && (
            <section
              aria-label="Gestión de apelaciones"
              className="rounded-2xl bg-[#151422] border border-[#27243D] divide-y divide-white/8 overflow-hidden"
            >
              {appealAdminError && (
                <div className="p-3 bg-rose-500/10 text-xs text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{appealAdminError}</span>
                </div>
              )}
              {adminAppeals.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Scale className="w-8 h-8 text-[#C084FC] mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    Sin apelaciones registradas
                  </p>
                  <p className="text-xs text-slate-400">
                    Cuando un usuario apele una sanción disciplinaria, el caso aparecerá aquí para su segunda revisión.
                  </p>
                </div>
              ) : (
                adminAppeals.map((appeal) => {
                  const isSameOriginalMod =
                    Boolean(profile.uid) &&
                    appeal.originalModeratorUid === profile.uid;
                  const isOpen =
                    appeal.status === 'pending' || appeal.status === 'reviewing';
                  const resolutionCheck = canModeratorResolveAppeal(
                    appeal,
                    profile.uid,
                    isCreator
                  );

                  return (
                    <div key={appeal.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs flex-wrap">
                            <span className="font-mono tabular-nums font-bold text-[#C084FC]">
                              {appeal.caseCode}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-bold text-white">
                              {appeal.appellantHandle}
                            </span>
                            <span className="text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-300">
                              {getMeasureMeta(appeal.sanctionMeasure).label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            Solicitud: {formatDateTimeShort(appeal.createdAtMs)} ·
                            Sanción ID: {appeal.sanctionId}
                          </p>
                        </div>

                        <span
                          className={`text-xs font-bold ${
                            appeal.status === 'approved'
                              ? 'text-emerald-400'
                              : appeal.status === 'rejected'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {appeal.status === 'approved'
                            ? 'Aprobada (revocada)'
                            : appeal.status === 'rejected'
                            ? 'Rechazada'
                            : 'Pendiente de revisión'}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3.5 space-y-1.5 text-xs">
                        <p className="text-slate-200 leading-relaxed">
                          {appeal.reason}
                        </p>
                        {appeal.additionalInfo && (
                          <p className="text-[11px] text-amber-200">
                            Información adicional: {appeal.additionalInfo}
                          </p>
                        )}
                      </div>

                      {isSameOriginalMod && isOpen && (
                        <p className="text-[11px] text-amber-300">
                          {!resolutionCheck.allowed
                            ? resolutionCheck.reason
                            : 'Nota de imparcialidad: emitiste la sanción original; cuando haya otro moderador autorizado disponible, delega esta segunda revisión.'}
                        </p>
                      )}

                      {isOpen ? (
                        !resolutionCheck.allowed ? (
                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
                            Esta segunda revisión debe ser resuelta por otro moderador o por la administración principal.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <label
                              htmlFor={`appeal-res-${appeal.id}`}
                              className="block text-[11px] font-medium text-slate-300"
                            >
                              Resolución de la apelación
                            </label>
                            <input
                              id={`appeal-res-${appeal.id}`}
                              type="text"
                              maxLength={600}
                              value={appealResolutionNotes[appeal.id] ?? ''}
                              onChange={(e) =>
                                setAppealResolutionNotes((prev) => ({
                                  ...prev,
                                  [appeal.id]: e.target.value,
                                }))
                              }
                              placeholder="Justificación de la resolución para el usuario y la auditoría..."
                              className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={resolvingAppealId === appeal.id}
                                onClick={() =>
                                  handleResolveAppealClick(appeal, 'rejected')
                                }
                                className="min-h-[40px] px-4 rounded-xl bg-[#1F1D33] hover:bg-rose-500/20 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Rechazar apelación</span>
                              </button>
                              <button
                                type="button"
                                disabled={resolvingAppealId === appeal.id}
                                onClick={() =>
                                  handleResolveAppealClick(appeal, 'approved')
                                }
                                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B172A] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Aprobar y revocar sanción</span>
                              </button>
                            </div>
                          </div>
                        )
                      ) : (
                        appeal.resolutionNote && (
                          <p className="text-xs text-slate-300">
                            <span className="text-[#C084FC] font-semibold">
                              Resolución ({appeal.reviewerHandle || 'Moderador'}):{' '}
                            </span>
                            {appeal.resolutionNote}
                          </p>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </section>
          )}

          {/* 3. Auditoría y decisiones Tab */}
          {adminTab === 'audit' && (
            <section
              aria-label="Registro de auditoría y decisiones"
              className="rounded-2xl bg-[#151422] border border-[#27243D] overflow-hidden"
            >
              {adminAudit.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <FileWarning className="w-8 h-8 text-[#C084FC] mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    Sin movimientos de auditoría todavía
                  </p>
                  <p className="text-xs text-slate-400">
                    Cada cambio de estado, medida disciplinaria o apelación resuelta quedará registrada aquí de forma inmutable.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {adminAudit.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono tabular-nums font-bold text-[#C084FC]">
                            {entry.caseCode}
                          </span>
                          <span className="font-semibold text-white">
                            {entry.targetHandle}
                          </span>
                          <span className="text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-400">
                            Por {entry.actorHandle}
                          </span>
                        </div>
                        <p className="text-slate-200 leading-snug">
                          {entry.summary}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {formatDateTimeShort(entry.createdAtMs)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. Admin's personal view */}
          {adminTab === 'personal' && renderUserSection()}
        </div>
      )}
    </div>
  );
};
