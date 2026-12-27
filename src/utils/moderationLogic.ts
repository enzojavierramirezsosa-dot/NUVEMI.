import type {
  DisciplinaryMeasure,
  DisciplinarySanction,
  ModerationAppeal,
  ModerationReport,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  ReportTargetType,
  VerificationTier,
} from '../types/zanderhub';

export interface ReportCategoryMeta {
  id: ReportCategory;
  label: string;
  description: string;
  defaultPriority: ReportPriority;
}

export const REPORT_CATEGORIES: readonly ReportCategoryMeta[] = [
  {
    id: 'harassment',
    label: 'Acoso y hostigamiento',
    description: 'Ataques contra otros usuarios.',
    defaultPriority: 'high',
  },
  {
    id: 'impersonation',
    label: 'Suplantación',
    description: 'Identidades falsas o impersonación.',
    defaultPriority: 'high',
  },
  {
    id: 'inappropriate',
    label: 'Contenido inapropiado',
    description: 'Material que infringe las normas.',
    defaultPriority: 'medium',
  },
  {
    id: 'discrimination',
    label: 'Discriminación',
    description: 'Ataques discriminatorios.',
    defaultPriority: 'high',
  },
  {
    id: 'spam',
    label: 'Spam',
    description: 'Publicaciones repetitivas o publicidad abusiva.',
    defaultPriority: 'low',
  },
  {
    id: 'fraud',
    label: 'Fraude o estafa',
    description: 'Intentos de engaño.',
    defaultPriority: 'high',
  },
  {
    id: 'ip',
    label: 'Propiedad intelectual',
    description: 'Uso no autorizado de obras.',
    defaultPriority: 'medium',
  },
  {
    id: 'threats',
    label: 'Amenazas',
    description: 'Amenazas contra personas.',
    defaultPriority: 'urgent',
  },
  {
    id: 'privacy',
    label: 'Privacidad',
    description: 'Divulgación de información privada.',
    defaultPriority: 'urgent',
  },
  {
    id: 'other',
    label: 'Otros',
    description: 'Infracciones no contempladas anteriormente.',
    defaultPriority: 'medium',
  },
] as const;

export interface ReportStatusMeta {
  id: ReportStatus;
  label: string;
  shortTag: string;
  description: string;
}

export const REPORT_STATUSES: readonly ReportStatusMeta[] = [
  {
    id: 'pending',
    label: 'Pendiente',
    shortTag: 'Sin revisar',
    description: 'La denuncia fue recibida y espera evaluación.',
  },
  {
    id: 'reviewing',
    label: 'En revisión',
    shortTag: 'Investigación',
    description: 'Un moderador está examinando el caso.',
  },
  {
    id: 'needs_info',
    label: 'Requiere información',
    shortTag: 'Pendiente de datos',
    description: 'Se necesita información adicional.',
  },
  {
    id: 'resolved',
    label: 'Resuelta',
    shortTag: 'Finalizada',
    description: 'Se tomó una decisión sobre la denuncia.',
  },
  {
    id: 'rejected',
    label: 'Rechazada',
    shortTag: 'No procede',
    description: 'No se encontraron motivos suficientes para aplicar medidas.',
  },
] as const;

export interface DisciplinaryMeasureMeta {
  id: DisciplinaryMeasure;
  label: string;
  application: string;
  requiresDuration: boolean;
}

export const DISCIPLINARY_MEASURES: readonly DisciplinaryMeasureMeta[] = [
  {
    id: 'none',
    label: 'Sin sanción',
    application: 'No se confirma la infracción.',
    requiresDuration: false,
  },
  {
    id: 'warning',
    label: 'Advertencia',
    application: 'Infracción leve.',
    requiresDuration: false,
  },
  {
    id: 'content_removal',
    label: 'Retirada de contenido',
    application: 'Publicación o comentario contrario a las normas.',
    requiresDuration: false,
  },
  {
    id: 'temp_restriction',
    label: 'Restricción temporal',
    application: 'Limitación de determinadas actividades.',
    requiresDuration: true,
  },
  {
    id: 'temp_suspension',
    label: 'Suspensión temporal',
    application: 'Bloqueo temporal de la cuenta.',
    requiresDuration: true,
  },
  {
    id: 'perm_suspension',
    label: 'Suspensión permanente',
    application: 'Casos graves o reiterados.',
    requiresDuration: false,
  },
] as const;

export const SDM_PRINCIPLES = [
  {
    id: 'impartiality',
    title: 'Imparcialidad',
    detail:
      'Las denuncias se evalúan por sus pruebas y circunstancias, nunca por la categoría de verificación (Diamante, Esmeralda o Rubí).',
  },
  {
    id: 'traceability',
    title: 'Trazabilidad',
    detail:
      'Cada cambio de estado, medida disciplinaria y apelación registra al moderador responsable y su motivo.',
  },
  {
    id: 'proportionality',
    title: 'Proporcionalidad',
    detail:
      'Las sanciones corresponden a la gravedad y reiteración de la infracción, sin castigos automáticos por volumen de reportes.',
  },
] as const;

export function getCategoryMeta(category: ReportCategory): ReportCategoryMeta {
  return (
    REPORT_CATEGORIES.find((c) => c.id === category) ??
    REPORT_CATEGORIES[REPORT_CATEGORIES.length - 1]
  );
}

export function getStatusMeta(status: ReportStatus): ReportStatusMeta {
  return REPORT_STATUSES.find((s) => s.id === status) ?? REPORT_STATUSES[0];
}

export function getMeasureMeta(
  measure: DisciplinaryMeasure
): DisciplinaryMeasureMeta {
  return (
    DISCIPLINARY_MEASURES.find((m) => m.id === measure) ??
    DISCIPLINARY_MEASURES[0]
  );
}

export function buildReportLockId(
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string
): string {
  const cleanUid = reporterId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanTarget = targetId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `${cleanUid}_${targetType}_${cleanTarget}`.slice(0, 128);
}

export function generateCaseCode(nowMs = Date.now(), randomSeed?: string): string {
  const suffix = (
    randomSeed || Math.random().toString(36).slice(2, 6)
  )
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .padEnd(4, 'X')
    .slice(0, 4);
  const timeCode = Math.floor(nowMs / 1000)
    .toString(36)
    .toUpperCase()
    .slice(-5)
    .padStart(5, '0');
  return `#SDM-${timeCode}${suffix}`;
}

export function createModerationReportDraft(
  input: {
    reporterId: string;
    reporterHandle: string;
    targetType: ReportTargetType;
    targetId: string;
    postId?: string;
    commentId?: string;
    targetUid: string;
    targetAuthorName: string;
    targetHandle: string;
    targetVerifiedTier?: VerificationTier;
    targetPreview: string;
    category: ReportCategory;
    description: string;
    evidenceNote?: string;
  },
  existingReports: ModerationReport[],
  nowMs = Date.now()
): { report: ModerationReport | null; error: string | null } {
  const reporterId = input.reporterId.trim();
  const targetUid = input.targetUid.trim();
  const targetId = input.targetId.trim();

  if (!reporterId) {
    return { report: null, error: 'Debes iniciar sesión para enviar una denuncia.' };
  }
  if (!targetId || !targetUid) {
    return { report: null, error: 'No se pudo identificar el elemento denunciado.' };
  }
  if (reporterId === targetUid) {
    return {
      report: null,
      error: 'No puedes presentar una denuncia contra tu propia cuenta o contenido.',
    };
  }

  const cleanDescription = input.description.trim();
  if (cleanDescription.length < 10) {
    return {
      report: null,
      error: 'Describe el motivo de la denuncia con al menos 10 caracteres.',
    };
  }
  if (cleanDescription.length > 1000) {
    return {
      report: null,
      error: 'La descripción no puede superar los 1000 caracteres.',
    };
  }

  const alreadyReported = existingReports.some(
    (r) =>
      r.reporterId === reporterId &&
      r.targetType === input.targetType &&
      r.targetId === targetId
  );
  if (alreadyReported) {
    return {
      report: null,
      error:
        'Ya enviaste una denuncia sobre este elemento. Puedes consultar su estado en Denuncias y Apelaciones.',
    };
  }

  const categoryMeta = getCategoryMeta(input.category);
  const reportId = `rep-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;

  // Note: A report ALWAYS begins in 'pending' with NO automatic sanction.
  const report: ModerationReport = {
    id: reportId,
    caseCode: generateCaseCode(nowMs, reportId.slice(-4)),
    reporterId,
    reporterHandle: input.reporterHandle.trim().toLowerCase(),
    targetType: input.targetType,
    targetId,
    postId: input.postId,
    commentId: input.commentId,
    targetUid,
    targetAuthorName: input.targetAuthorName.trim().slice(0, 60) || 'Usuario',
    targetHandle: input.targetHandle.trim().toLowerCase().slice(0, 32) || '@usuario',
    targetVerifiedTier: input.targetVerifiedTier ?? 'none',
    targetPreview: input.targetPreview.trim().slice(0, 280) || 'Contenido reportado',
    category: input.category,
    priority: categoryMeta.defaultPriority,
    status: 'pending',
    description: cleanDescription,
    evidenceNote: input.evidenceNote?.trim().slice(0, 400) || undefined,
    duplicateCount: 1,
    flaggedAbuse: false,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  return { report, error: null };
}

export function evaluateAbuseAndDuplicates(
  reports: ModerationReport[],
  windowMs = 60 * 60 * 1000
): {
  targetReportCounts: Record<string, number>;
  coordinatedTargetKeys: string[];
  highFrequencyReporters: string[];
} {
  const targetReportCounts: Record<string, number> = {};
  const targetTimestamps: Record<string, number[]> = {};
  const reporterRejectedCounts: Record<string, number> = {};

  for (const r of reports) {
    const tKey = `${r.targetType}:${r.targetId}`;
    targetReportCounts[tKey] = (targetReportCounts[tKey] ?? 0) + 1;
    if (!targetTimestamps[tKey]) targetTimestamps[tKey] = [];
    targetTimestamps[tKey].push(r.createdAtMs);

    if (r.status === 'rejected') {
      reporterRejectedCounts[r.reporterId] =
        (reporterRejectedCounts[r.reporterId] ?? 0) + 1;
    }
  }

  const coordinatedTargetKeys: string[] = [];
  for (const [tKey, timestamps] of Object.entries(targetTimestamps)) {
    if (timestamps.length < 3) continue;
    const sorted = [...timestamps].sort((a, b) => a - b);
    for (let i = 0; i <= sorted.length - 3; i++) {
      if (sorted[i + 2] - sorted[i] <= windowMs) {
        coordinatedTargetKeys.push(tKey);
        break;
      }
    }
  }

  const highFrequencyReporters = Object.entries(reporterRejectedCounts)
    .filter(([, count]) => count >= 3)
    .map(([uid]) => uid);

  return {
    targetReportCounts,
    coordinatedTargetKeys,
    highFrequencyReporters,
  };
}

export function getEffectiveSanctionStatus(
  sanction: DisciplinarySanction,
  nowMs = Date.now()
): 'active' | 'expired' | 'overturned' {
  if (sanction.status === 'overturned') return 'overturned';
  if (sanction.status === 'expired') return 'expired';
  if (
    typeof sanction.expiresAtMs === 'number' &&
    sanction.expiresAtMs > 0 &&
    nowMs >= sanction.expiresAtMs
  ) {
    return 'expired';
  }
  return 'active';
}

export function getActiveUserEnforcement(
  sanctions: DisciplinarySanction[],
  nowMs = Date.now()
): {
  isSuspended: boolean;
  isRestricted: boolean;
  suspensionSanction: DisciplinarySanction | null;
  restrictionSanction: DisciplinarySanction | null;
  activeWarnings: DisciplinarySanction[];
} {
  let suspensionSanction: DisciplinarySanction | null = null;
  let restrictionSanction: DisciplinarySanction | null = null;
  const activeWarnings: DisciplinarySanction[] = [];

  const sorted = [...sanctions].sort((a, b) => b.createdAtMs - a.createdAtMs);
  for (const s of sorted) {
    const status = getEffectiveSanctionStatus(s, nowMs);
    if (status !== 'active') continue;
    if (s.measure === 'perm_suspension' || s.measure === 'temp_suspension') {
      if (
        !suspensionSanction ||
        (s.measure === 'perm_suspension' &&
          suspensionSanction.measure !== 'perm_suspension')
      ) {
        suspensionSanction = s;
      }
    } else if (s.measure === 'temp_restriction') {
      if (!restrictionSanction) {
        restrictionSanction = s;
      }
    } else if (s.measure === 'warning') {
      activeWarnings.push(s);
    }
  }

  return {
    isSuspended: suspensionSanction !== null,
    isRestricted: restrictionSanction !== null,
    suspensionSanction,
    restrictionSanction,
    activeWarnings,
  };
}

export function computeModerationMetrics(
  reports: ModerationReport[],
  appeals: ModerationAppeal[]
): {
  total: number;
  pending: number;
  reviewing: number;
  needsInfo: number;
  resolved: number;
  rejected: number;
  urgentOpen: number;
  pendingAppeals: number;
} {
  let pending = 0;
  let reviewing = 0;
  let needsInfo = 0;
  let resolved = 0;
  let rejected = 0;
  let urgentOpen = 0;

  for (const r of reports) {
    if (r.status === 'pending') pending += 1;
    else if (r.status === 'reviewing') reviewing += 1;
    else if (r.status === 'needs_info') needsInfo += 1;
    else if (r.status === 'resolved') resolved += 1;
    else if (r.status === 'rejected') rejected += 1;

    if (
      r.priority === 'urgent' &&
      (r.status === 'pending' || r.status === 'reviewing' || r.status === 'needs_info')
    ) {
      urgentOpen += 1;
    }
  }

  const pendingAppeals = appeals.filter(
    (a) => a.status === 'pending' || a.status === 'reviewing'
  ).length;

  return {
    total: reports.length,
    pending,
    reviewing,
    needsInfo,
    resolved,
    rejected,
    urgentOpen,
    pendingAppeals,
  };
}

export type ModerationDateRange = 'all' | '24h' | '7d' | '30d';

export function filterModerationReports(
  reports: ModerationReport[],
  filters: {
    status?: ReportStatus | 'all';
    category?: ReportCategory | 'all';
    priority?: ReportPriority | 'all';
    dateRange?: ModerationDateRange;
    searchQuery?: string;
    nowMs?: number;
  }
): ModerationReport[] {
  const nowMs = filters.nowMs ?? Date.now();
  const q = (filters.searchQuery ?? '').trim().toLowerCase();
  const cutoffMs =
    filters.dateRange === '24h'
      ? nowMs - 24 * 60 * 60 * 1000
      : filters.dateRange === '7d'
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : filters.dateRange === '30d'
      ? nowMs - 30 * 24 * 60 * 60 * 1000
      : 0;

  const priorityRank: Record<ReportPriority, number> = {
    urgent: 4,
    high: 3,
    medium: 2,
    low: 1,
  };

  return reports
    .filter((r) => {
      if (filters.status && filters.status !== 'all' && r.status !== filters.status) {
        return false;
      }
      if (
        filters.category &&
        filters.category !== 'all' &&
        r.category !== filters.category
      ) {
        return false;
      }
      if (
        filters.priority &&
        filters.priority !== 'all' &&
        r.priority !== filters.priority
      ) {
        return false;
      }
      if (cutoffMs > 0 && r.createdAtMs < cutoffMs) {
        return false;
      }
      if (!q) return true;
      return (
        r.caseCode.toLowerCase().includes(q) ||
        r.targetHandle.toLowerCase().includes(q) ||
        r.targetAuthorName.toLowerCase().includes(q) ||
        r.targetPreview.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aOpen =
        a.status === 'pending' || a.status === 'reviewing' || a.status === 'needs_info';
      const bOpen =
        b.status === 'pending' || b.status === 'reviewing' || b.status === 'needs_info';
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      if (aOpen && priorityRank[a.priority] !== priorityRank[b.priority]) {
        return priorityRank[b.priority] - priorityRank[a.priority];
      }
      return b.createdAtMs - a.createdAtMs;
    });
}

export function createAppealDraft(
  input: {
    sanction: DisciplinarySanction;
    appellantId: string;
    appellantHandle: string;
    reason: string;
    additionalInfo?: string;
  },
  existingAppeals: ModerationAppeal[],
  nowMs = Date.now()
): { appeal: ModerationAppeal | null; error: string | null } {
  if (!input.appellantId || input.sanction.targetUid !== input.appellantId) {
    return {
      appeal: null,
      error: 'Solo la cuenta sancionada puede presentar una apelación.',
    };
  }
  if (input.sanction.status === 'overturned') {
    return {
      appeal: null,
      error: 'Esta sanción ya fue revocada.',
    };
  }
  if (existingAppeals.some((a) => a.sanctionId === input.sanction.id)) {
    return {
      appeal: null,
      error: 'Ya existe una apelación registrada para esta sanción.',
    };
  }
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 15) {
    return {
      appeal: null,
      error: 'Explica los motivos de tu apelación con al menos 15 caracteres.',
    };
  }

  return {
    error: null,
    appeal: {
      id: `appeal_${input.sanction.id}`,
      sanctionId: input.sanction.id,
      reportId: input.sanction.reportId,
      caseCode: input.sanction.caseCode,
      appellantId: input.appellantId,
      appellantHandle: input.appellantHandle.trim().toLowerCase(),
      sanctionMeasure: input.sanction.measure,
      originalModeratorUid: input.sanction.moderatorUid,
      reason: cleanReason.slice(0, 1000),
      additionalInfo: input.additionalInfo?.trim().slice(0, 500) || undefined,
      status: 'pending',
      createdAtMs: nowMs,
    },
  };
}

export function canModeratorResolveAppeal(
  appeal: Pick<ModerationAppeal, 'originalModeratorUid' | 'status'>,
  reviewerUid: string | undefined,
  isCreator: boolean
): { allowed: boolean; reason?: string } {
  if (!reviewerUid) {
    return { allowed: false, reason: 'Debes iniciar sesión como moderador.' };
  }
  if (appeal.status === 'approved' || appeal.status === 'rejected') {
    return { allowed: false, reason: 'Esta apelación ya fue resuelta.' };
  }
  if (isCreator) {
    return { allowed: true };
  }
  if (appeal.originalModeratorUid === reviewerUid) {
    return {
      allowed: false,
      reason:
        'Principio de imparcialidad: un moderador delegado no puede resolver la apelación de una sanción que aplicó personalmente.',
    };
  }
  return { allowed: true };
}

export function validateModeratorCandidateHandle(
  rawHandle: string,
  creatorHandle?: string
): { handleKey: string; handle: string; error: string | null } {
  const handleKey = rawHandle
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
  if (
    handleKey.length < 2 ||
    handleKey.length > 30 ||
    !/^[a-z0-9_.-]+$/.test(handleKey)
  ) {
    return {
      handleKey,
      handle: `@${handleKey}`,
      error:
        'Escribe un @usuario válido (entre 2 y 30 caracteres sin espacios).',
    };
  }
  const normalizedCreatorKey = creatorHandle
    ?.trim()
    .toLowerCase()
    .replace(/^@+/, '');
  if (normalizedCreatorKey && handleKey === normalizedCreatorKey) {
    return {
      handleKey,
      handle: `@${handleKey}`,
      error: 'La cuenta creadora principal ya posee privilegios completos.',
    };
  }
  return {
    handleKey,
    handle: `@${handleKey}`,
    error: null,
  };
}
