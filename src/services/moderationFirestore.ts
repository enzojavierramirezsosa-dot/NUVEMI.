import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AppealStatus,
  DelegatedModerator,
  DisciplinaryMeasure,
  DisciplinarySanction,
  ModerationAppeal,
  ModerationAuditEntry,
  ModerationReport,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  ReportTargetType,
  VerificationTier,
} from '../types/zanderhub';
import {
  buildReportLockId,
  getMeasureMeta,
  getStatusMeta,
  validateModeratorCandidateHandle,
} from '../utils/moderationLogic';

function sanitizeHandle(raw: unknown): string {
  const cleaned = String(raw ?? '@usuario')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  const key = cleaned.replace(/^@+/, '').replace(/[^a-z0-9_.-]/g, '') || 'usuario';
  return `@${key.slice(0, 30)}`;
}

function parseTier(raw: unknown): VerificationTier {
  if (
    raw === 'creator' ||
    raw === 'diamond' ||
    raw === 'emerald' ||
    raw === 'ruby' ||
    raw === 'verified'
  ) {
    return raw === 'verified' ? 'diamond' : raw;
  }
  return 'none';
}

function parseCategory(raw: unknown): ReportCategory {
  const valid: ReportCategory[] = [
    'harassment',
    'impersonation',
    'inappropriate',
    'discrimination',
    'spam',
    'fraud',
    'ip',
    'threats',
    'privacy',
    'other',
  ];
  return valid.includes(raw as ReportCategory) ? (raw as ReportCategory) : 'other';
}

function parsePriority(raw: unknown): ReportPriority {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'urgent') {
    return raw;
  }
  return 'medium';
}

function parseStatus(raw: unknown): ReportStatus {
  if (
    raw === 'pending' ||
    raw === 'reviewing' ||
    raw === 'needs_info' ||
    raw === 'resolved' ||
    raw === 'rejected'
  ) {
    return raw;
  }
  return 'pending';
}

function parseTargetType(raw: unknown): ReportTargetType {
  if (raw === 'post' || raw === 'comment' || raw === 'user') return raw;
  return 'post';
}

function parseMeasure(raw: unknown): DisciplinaryMeasure | undefined {
  if (
    raw === 'none' ||
    raw === 'warning' ||
    raw === 'content_removal' ||
    raw === 'temp_restriction' ||
    raw === 'temp_suspension' ||
    raw === 'perm_suspension'
  ) {
    return raw;
  }
  return undefined;
}

function mapReportDoc(id: string, data: Record<string, unknown>): ModerationReport {
  return {
    id,
    caseCode: String(data.caseCode ?? '#SDM-CASE'),
    reporterId: String(data.reporterId ?? ''),
    reporterHandle: sanitizeHandle(data.reporterHandle),
    targetType: parseTargetType(data.targetType),
    targetId: String(data.targetId ?? ''),
    postId: typeof data.postId === 'string' ? data.postId : undefined,
    commentId: typeof data.commentId === 'string' ? data.commentId : undefined,
    targetUid: String(data.targetUid ?? ''),
    targetAuthorName: String(data.targetAuthorName ?? 'Usuario'),
    targetHandle: sanitizeHandle(data.targetHandle),
    targetVerifiedTier: parseTier(data.targetVerifiedTier),
    targetPreview: String(data.targetPreview ?? ''),
    category: parseCategory(data.category),
    priority: parsePriority(data.priority),
    status: parseStatus(data.status),
    description: String(data.description ?? ''),
    evidenceNote:
      typeof data.evidenceNote === 'string' ? data.evidenceNote : undefined,
    duplicateCount:
      typeof data.duplicateCount === 'number' ? data.duplicateCount : 1,
    flaggedAbuse: Boolean(data.flaggedAbuse),
    assignedModeratorId:
      typeof data.assignedModeratorId === 'string'
        ? data.assignedModeratorId
        : undefined,
    assignedModeratorHandle:
      typeof data.assignedModeratorHandle === 'string'
        ? data.assignedModeratorHandle
        : undefined,
    infoRequestMessage:
      typeof data.infoRequestMessage === 'string'
        ? data.infoRequestMessage
        : undefined,
    additionalInfoResponse:
      typeof data.additionalInfoResponse === 'string'
        ? data.additionalInfoResponse
        : undefined,
    decisionMeasure: parseMeasure(data.decisionMeasure),
    decisionNote:
      typeof data.decisionNote === 'string' ? data.decisionNote : undefined,
    publicResolutionSummary:
      typeof data.publicResolutionSummary === 'string'
        ? data.publicResolutionSummary
        : undefined,
    createdAtMs:
      typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
    updatedAtMs:
      typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now(),
    resolvedAtMs:
      typeof data.resolvedAtMs === 'number' ? data.resolvedAtMs : undefined,
  };
}

function mapSanctionDoc(
  id: string,
  data: Record<string, unknown>
): DisciplinarySanction {
  const measure = parseMeasure(data.measure);
  return {
    id,
    reportId: String(data.reportId ?? ''),
    caseCode: String(data.caseCode ?? '#SDM-CASE'),
    targetUid: String(data.targetUid ?? ''),
    targetHandle: sanitizeHandle(data.targetHandle),
    targetVerifiedTier: parseTier(data.targetVerifiedTier),
    measure:
      measure && measure !== 'none'
        ? measure
        : ('warning' as Exclude<DisciplinaryMeasure, 'none'>),
    reason: String(data.reason ?? ''),
    category: parseCategory(data.category),
    moderatorUid: String(data.moderatorUid ?? ''),
    moderatorHandle: sanitizeHandle(data.moderatorHandle),
    status:
      data.status === 'overturned'
        ? 'overturned'
        : data.status === 'expired'
        ? 'expired'
        : 'active',
    durationHours:
      typeof data.durationHours === 'number' ? data.durationHours : undefined,
    expiresAtMs:
      typeof data.expiresAtMs === 'number' ? data.expiresAtMs : undefined,
    createdAtMs:
      typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
    overturnedAtMs:
      typeof data.overturnedAtMs === 'number' ? data.overturnedAtMs : undefined,
    overturnedByUid:
      typeof data.overturnedByUid === 'string'
        ? data.overturnedByUid
        : undefined,
  };
}

function mapAppealDoc(id: string, data: Record<string, unknown>): ModerationAppeal {
  const measure = parseMeasure(data.sanctionMeasure);
  const status: AppealStatus =
    data.status === 'approved' ||
    data.status === 'rejected' ||
    data.status === 'reviewing'
      ? data.status
      : 'pending';
  return {
    id,
    sanctionId: String(data.sanctionId ?? ''),
    reportId: String(data.reportId ?? ''),
    caseCode: String(data.caseCode ?? '#SDM-CASE'),
    appellantId: String(data.appellantId ?? ''),
    appellantHandle: sanitizeHandle(data.appellantHandle),
    sanctionMeasure:
      measure && measure !== 'none'
        ? measure
        : ('warning' as Exclude<DisciplinaryMeasure, 'none'>),
    originalModeratorUid: String(data.originalModeratorUid ?? ''),
    reason: String(data.reason ?? ''),
    additionalInfo:
      typeof data.additionalInfo === 'string' ? data.additionalInfo : undefined,
    status,
    reviewerUid:
      typeof data.reviewerUid === 'string' ? data.reviewerUid : undefined,
    reviewerHandle:
      typeof data.reviewerHandle === 'string' ? data.reviewerHandle : undefined,
    resolutionNote:
      typeof data.resolutionNote === 'string' ? data.resolutionNote : undefined,
    createdAtMs:
      typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
    resolvedAtMs:
      typeof data.resolvedAtMs === 'number' ? data.resolvedAtMs : undefined,
  };
}

export async function checkDuplicateReportLockRemote(
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string
): Promise<boolean> {
  const cleanTargetId = targetId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const lockId = buildReportLockId(reporterId, targetType, cleanTargetId);
  const path = `reportLocks/${lockId}`;
  try {
    const snap = await getDoc(doc(db, 'reportLocks', lockId));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitModerationReportRemote(
  report: ModerationReport
): Promise<ModerationReport> {
  const cleanTargetId = report.targetId
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 80);
  const lockId = buildReportLockId(report.reporterId, report.targetType, cleanTargetId);
  const alreadyExists = await checkDuplicateReportLockRemote(
    report.reporterId,
    report.targetType,
    cleanTargetId
  );
  if (alreadyExists) {
    throw new Error(
      'Ya enviaste una denuncia sobre este elemento. Puedes seguir su estado en Denuncias y Apelaciones.'
    );
  }

  const sanitizedReport: ModerationReport = {
    ...report,
    targetId: cleanTargetId,
    reporterHandle: sanitizeHandle(report.reporterHandle),
    targetHandle: sanitizeHandle(report.targetHandle),
  };

  const payload: Record<string, unknown> = {
    caseCode: sanitizedReport.caseCode.slice(0, 24),
    reporterId: sanitizedReport.reporterId,
    reporterHandle: sanitizedReport.reporterHandle,
    targetType: sanitizedReport.targetType,
    targetId: cleanTargetId,
    targetUid: sanitizedReport.targetUid.slice(0, 128),
    targetAuthorName: sanitizedReport.targetAuthorName.slice(0, 60),
    targetHandle: sanitizedReport.targetHandle,
    targetVerifiedTier: sanitizedReport.targetVerifiedTier,
    targetPreview: sanitizedReport.targetPreview.slice(0, 280),
    category: sanitizedReport.category,
    priority: sanitizedReport.priority,
    status: 'pending',
    description: sanitizedReport.description.slice(0, 1000),
    duplicateCount: 1,
    flaggedAbuse: false,
    createdAtMs: sanitizedReport.createdAtMs,
    updatedAtMs: sanitizedReport.updatedAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (sanitizedReport.postId) {
    payload.postId = sanitizedReport.postId.slice(0, 128);
  }
  if (sanitizedReport.commentId) {
    payload.commentId = sanitizedReport.commentId.slice(0, 128);
  }
  if (sanitizedReport.evidenceNote) {
    payload.evidenceNote = sanitizedReport.evidenceNote.slice(0, 400);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'reportLocks', lockId), {
    reporterId: sanitizedReport.reporterId,
    targetType: sanitizedReport.targetType,
    targetId: cleanTargetId,
    reportId: sanitizedReport.id,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'reports', sanitizedReport.id), payload);

  try {
    await batch.commit();
    return sanitizedReport;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reports/${sanitizedReport.id}`);
  }
}

export async function fetchMyReportsRemote(
  uid: string
): Promise<ModerationReport[]> {
  const path = 'reports';
  try {
    const q = query(
      collection(db, path),
      where('reporterId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapReportDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitAdditionalReportInfoRemote(
  reportId: string,
  additionalInfoResponse: string
): Promise<void> {
  const path = `reports/${reportId}`;
  const nowMs = Date.now();
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      additionalInfoResponse: additionalInfoResponse.trim().slice(0, 600),
      status: 'reviewing',
      updatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllReportsForAdminRemote(): Promise<
  ModerationReport[]
> {
  const path = 'reports';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAtMs', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapReportDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMySanctionsRemote(
  uid: string
): Promise<DisciplinarySanction[]> {
  const path = 'sanctions';
  try {
    const q = query(
      collection(db, path),
      where('targetUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSanctionDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllSanctionsForAdminRemote(): Promise<
  DisciplinarySanction[]
> {
  const path = 'sanctions';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAtMs', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapSanctionDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateReportDecisionRemote(params: {
  report: ModerationReport;
  nextStatus: ReportStatus;
  nextPriority: ReportPriority;
  moderatorUid: string;
  moderatorHandle: string;
  measure: DisciplinaryMeasure;
  durationHours?: number;
  infoRequestMessage?: string;
  decisionNote?: string;
  flaggedAbuse?: boolean;
}): Promise<{
  updatedReport: ModerationReport;
  createdSanction?: DisciplinarySanction;
  auditEntry: ModerationAuditEntry;
  removedPostId?: string;
  removedComment?: { postId: string; commentId: string };
}> {
  const nowMs = Date.now();
  const cleanModHandle = sanitizeHandle(params.moderatorHandle);
  const cleanDecisionNote = params.decisionNote?.trim().slice(0, 600);
  const cleanInfoRequest = params.infoRequestMessage?.trim().slice(0, 400);
  const measureMeta = getMeasureMeta(params.measure);
  const statusMeta = getStatusMeta(params.nextStatus);
  const isTerminal = params.nextStatus === 'resolved' || params.nextStatus === 'rejected';

  const publicResolutionSummary = isTerminal
    ? params.nextStatus === 'rejected'
      ? 'Caso cerrado sin infracción confirmada tras revisión imparcial.'
      : params.measure === 'none'
      ? 'Caso resuelto sin sanción disciplinaria.'
      : `Caso resuelto con medida aplicada: ${measureMeta.label}.`
    : params.nextStatus === 'needs_info'
    ? 'El equipo de moderación solicitó información adicional.'
    : undefined;

  const reportPatch: Record<string, unknown> = {
    status: params.nextStatus,
    priority: params.nextPriority,
    assignedModeratorId: params.moderatorUid,
    assignedModeratorHandle: cleanModHandle,
    decisionMeasure: params.measure,
    flaggedAbuse: Boolean(params.flaggedAbuse),
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  };

  if (cleanDecisionNote) {
    reportPatch.decisionNote = cleanDecisionNote;
  }
  if (cleanInfoRequest && params.nextStatus === 'needs_info') {
    reportPatch.infoRequestMessage = cleanInfoRequest;
  }
  if (publicResolutionSummary) {
    reportPatch.publicResolutionSummary = publicResolutionSummary.slice(0, 300);
  }
  if (isTerminal) {
    reportPatch.resolvedAtMs = nowMs;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'reports', params.report.id), reportPatch);

  let createdSanction: DisciplinarySanction | undefined;
  const shouldCreateSanction =
    params.nextStatus === 'resolved' && params.measure !== 'none';

  if (shouldCreateSanction) {
    const sanctionId = `san-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
    const hasDuration =
      (params.measure === 'temp_restriction' ||
        params.measure === 'temp_suspension') &&
      typeof params.durationHours === 'number' &&
      params.durationHours > 0;
    const expiresAtMs = hasDuration
      ? nowMs + Math.round(params.durationHours!) * 60 * 60 * 1000
      : undefined;

    const sanctionPayload: Record<string, unknown> = {
      reportId: params.report.id,
      caseCode: params.report.caseCode,
      targetUid: params.report.targetUid,
      targetHandle: sanitizeHandle(params.report.targetHandle),
      targetVerifiedTier: params.report.targetVerifiedTier,
      measure: params.measure,
      reason:
        cleanDecisionNote ||
        `${measureMeta.label} aplicada tras revisión del caso ${params.report.caseCode}.`,
      category: params.report.category,
      moderatorUid: params.moderatorUid,
      moderatorHandle: cleanModHandle,
      status: 'active',
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (hasDuration && expiresAtMs) {
      sanctionPayload.durationHours = Math.round(params.durationHours!);
      sanctionPayload.expiresAtMs = expiresAtMs;
    }

    batch.set(doc(db, 'sanctions', sanctionId), sanctionPayload);
    createdSanction = {
      id: sanctionId,
      reportId: params.report.id,
      caseCode: params.report.caseCode,
      targetUid: params.report.targetUid,
      targetHandle: sanitizeHandle(params.report.targetHandle),
      targetVerifiedTier: params.report.targetVerifiedTier,
      measure: params.measure as Exclude<DisciplinaryMeasure, 'none'>,
      reason: String(sanctionPayload.reason),
      category: params.report.category,
      moderatorUid: params.moderatorUid,
      moderatorHandle: cleanModHandle,
      status: 'active',
      durationHours: hasDuration ? Math.round(params.durationHours!) : undefined,
      expiresAtMs,
      createdAtMs: nowMs,
    };
  }

  const auditId = `aud-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
  const actionType: ModerationAuditEntry['actionType'] = params.flaggedAbuse
    ? 'abuse_flagged'
    : shouldCreateSanction && params.measure === 'content_removal'
    ? 'content_removed'
    : shouldCreateSanction
    ? 'sanction_applied'
    : 'status_change';

  const summary = shouldCreateSanction
    ? `${statusMeta.label} · ${measureMeta.label}${
        cleanDecisionNote ? `: ${cleanDecisionNote}` : ''
      }`
    : `${statusMeta.label}${cleanDecisionNote ? `: ${cleanDecisionNote}` : ''}`;

  const auditPayload: Record<string, unknown> = {
    reportId: params.report.id,
    caseCode: params.report.caseCode,
    actorUid: params.moderatorUid,
    actorHandle: cleanModHandle,
    actionType,
    measure: params.measure,
    summary: summary.slice(0, 400),
    targetHandle: sanitizeHandle(params.report.targetHandle),
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
  };
  if (createdSanction) {
    auditPayload.sanctionId = createdSanction.id;
  }
  batch.set(doc(db, 'moderationAudit', auditId), auditPayload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `reports/${params.report.id}`
    );
  }

  let removedPostId: string | undefined;
  let removedComment: { postId: string; commentId: string } | undefined;

  if (params.nextStatus === 'resolved' && params.measure === 'content_removal') {
    if (params.report.targetType === 'post' && params.report.postId) {
      try {
        await deleteDoc(doc(db, 'posts', params.report.postId));
        removedPostId = params.report.postId;
      } catch {
        // Content may already be deleted by its author
      }
    } else if (
      params.report.targetType === 'comment' &&
      params.report.postId &&
      params.report.commentId
    ) {
      try {
        await deleteDoc(
          doc(
            db,
            'posts',
            params.report.postId,
            'comments',
            params.report.commentId
          )
        );
        removedComment = {
          postId: params.report.postId,
          commentId: params.report.commentId,
        };
      } catch {
        // Comment may already be deleted
      }
    }
  }

  return {
    updatedReport: {
      ...params.report,
      status: params.nextStatus,
      priority: params.nextPriority,
      assignedModeratorId: params.moderatorUid,
      assignedModeratorHandle: cleanModHandle,
      decisionMeasure: params.measure,
      decisionNote: cleanDecisionNote ?? params.report.decisionNote,
      infoRequestMessage:
        params.nextStatus === 'needs_info'
          ? cleanInfoRequest ?? params.report.infoRequestMessage
          : params.report.infoRequestMessage,
      publicResolutionSummary:
        publicResolutionSummary ?? params.report.publicResolutionSummary,
      flaggedAbuse: Boolean(params.flaggedAbuse),
      updatedAtMs: nowMs,
      resolvedAtMs: isTerminal ? nowMs : params.report.resolvedAtMs,
    },
    createdSanction,
    removedPostId,
    removedComment,
    auditEntry: {
      id: auditId,
      reportId: params.report.id,
      sanctionId: createdSanction?.id,
      caseCode: params.report.caseCode,
      actorUid: params.moderatorUid,
      actorHandle: cleanModHandle,
      actionType,
      measure: params.measure,
      summary: summary.slice(0, 400),
      targetHandle: sanitizeHandle(params.report.targetHandle),
      createdAtMs: nowMs,
    },
  };
}

export async function submitAppealRemote(
  appeal: ModerationAppeal
): Promise<ModerationAppeal> {
  const path = `appeals/${appeal.id}`;
  const cleanHandle = sanitizeHandle(appeal.appellantHandle);
  const payload: Record<string, unknown> = {
    sanctionId: appeal.sanctionId,
    reportId: appeal.reportId,
    caseCode: appeal.caseCode.slice(0, 24),
    appellantId: appeal.appellantId,
    appellantHandle: cleanHandle,
    sanctionMeasure: appeal.sanctionMeasure,
    originalModeratorUid: appeal.originalModeratorUid,
    reason: appeal.reason.trim().slice(0, 1000),
    status: 'pending',
    createdAtMs: appeal.createdAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (appeal.additionalInfo) {
    payload.additionalInfo = appeal.additionalInfo.trim().slice(0, 500);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'appeals', appeal.id), payload);
  try {
    await batch.commit();
    return { ...appeal, appellantHandle: cleanHandle };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyAppealsRemote(
  uid: string
): Promise<ModerationAppeal[]> {
  const path = 'appeals';
  try {
    const q = query(
      collection(db, path),
      where('appellantId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAppealDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAppealsForAdminRemote(): Promise<
  ModerationAppeal[]
> {
  const path = 'appeals';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAtMs', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapAppealDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveAppealRemote(params: {
  appeal: ModerationAppeal;
  decision: 'approved' | 'rejected';
  reviewerUid: string;
  reviewerHandle: string;
  resolutionNote: string;
}): Promise<{
  updatedAppeal: ModerationAppeal;
  auditEntry: ModerationAuditEntry;
}> {
  const nowMs = Date.now();
  const cleanReviewerHandle = sanitizeHandle(params.reviewerHandle);
  const cleanNote = params.resolutionNote.trim().slice(0, 600);
  const batch = writeBatch(db);

  batch.update(doc(db, 'appeals', params.appeal.id), {
    status: params.decision,
    reviewerUid: params.reviewerUid,
    reviewerHandle: cleanReviewerHandle,
    resolutionNote: cleanNote,
    resolvedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });

  if (params.decision === 'approved') {
    batch.update(doc(db, 'sanctions', params.appeal.sanctionId), {
      status: 'overturned',
      overturnedAtMs: nowMs,
      overturnedByUid: params.reviewerUid,
      updatedAt: serverTimestamp(),
    });
  }

  const auditId = `aud-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
  const summary =
    params.decision === 'approved'
      ? `Apelación aceptada y sanción revocada: ${cleanNote}`
      : `Apelación rechazada (sanción ratificada): ${cleanNote}`;

  batch.set(doc(db, 'moderationAudit', auditId), {
    reportId: params.appeal.reportId,
    appealId: params.appeal.id,
    sanctionId: params.appeal.sanctionId,
    caseCode: params.appeal.caseCode,
    actorUid: params.reviewerUid,
    actorHandle: cleanReviewerHandle,
    actionType: 'appeal_resolved',
    summary: summary.slice(0, 400),
    targetHandle: sanitizeHandle(params.appeal.appellantHandle),
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `appeals/${params.appeal.id}`
    );
  }

  return {
    updatedAppeal: {
      ...params.appeal,
      status: params.decision,
      reviewerUid: params.reviewerUid,
      reviewerHandle: cleanReviewerHandle,
      resolutionNote: cleanNote,
      resolvedAtMs: nowMs,
    },
    auditEntry: {
      id: auditId,
      reportId: params.appeal.reportId,
      appealId: params.appeal.id,
      sanctionId: params.appeal.sanctionId,
      caseCode: params.appeal.caseCode,
      actorUid: params.reviewerUid,
      actorHandle: cleanReviewerHandle,
      actionType: 'appeal_resolved',
      summary: summary.slice(0, 400),
      targetHandle: sanitizeHandle(params.appeal.appellantHandle),
      createdAtMs: nowMs,
    },
  };
}

export async function fetchModerationAuditForAdminRemote(): Promise<
  ModerationAuditEntry[]
> {
  const path = 'moderationAudit';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAtMs', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        reportId: typeof data.reportId === 'string' ? data.reportId : undefined,
        appealId: typeof data.appealId === 'string' ? data.appealId : undefined,
        sanctionId:
          typeof data.sanctionId === 'string' ? data.sanctionId : undefined,
        caseCode: String(data.caseCode ?? '#SDM-AUDIT'),
        actorUid: String(data.actorUid ?? ''),
        actorHandle: sanitizeHandle(data.actorHandle),
        actionType:
          data.actionType === 'sanction_applied' ||
          data.actionType === 'content_removed' ||
          data.actionType === 'appeal_resolved' ||
          data.actionType === 'abuse_flagged'
            ? data.actionType
            : 'status_change',
        measure: parseMeasure(data.measure),
        summary: String(data.summary ?? ''),
        targetHandle: sanitizeHandle(data.targetHandle),
        createdAtMs:
          typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkIsActiveModeratorRemote(uid: string): Promise<boolean> {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, 'moderators', uid));
    return snap.exists() && snap.data().active === true;
  } catch {
    return false;
  }
}

export async function listDelegatedModeratorsRemote(): Promise<DelegatedModerator[]> {
  const path = 'moderators';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdAtMs =
          data.createdAt && typeof data.createdAt.toMillis === 'function'
            ? (data.createdAt.toMillis() as number)
            : Date.now();
        const updatedAtMs =
          data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? (data.updatedAt.toMillis() as number)
            : createdAtMs;
        return {
          uid: String(data.uid ?? d.id),
          handle: sanitizeHandle(data.handle),
          handleKey: String(data.handleKey ?? ''),
          active: Boolean(data.active),
          role: 'moderator' as const,
          grantedByUid: String(data.grantedByUid ?? ''),
          createdAtMs,
          updatedAtMs,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantDelegatedModeratorRemote(params: {
  rawHandle: string;
  grantorUid: string;
  creatorHandle?: string;
}): Promise<DelegatedModerator> {
  const check = validateModeratorCandidateHandle(
    params.rawHandle,
    params.creatorHandle
  );
  if (check.error) {
    throw new Error(check.error);
  }

  const usernamePath = `usernames/${check.handleKey}`;
  let targetUid = '';
  let targetHandle = check.handle;
  try {
    const unameSnap = await getDoc(doc(db, 'usernames', check.handleKey));
    if (!unameSnap.exists()) {
      throw new Error(
        `No encontramos ninguna cuenta registrada con ${check.handle}.`
      );
    }
    const uData = unameSnap.data() as { uid?: string; handle?: string };
    if (!uData.uid || uData.uid === params.grantorUid) {
      throw new Error(
        uData.uid === params.grantorUid
          ? 'Tu cuenta principal ya tiene acceso total de administración.'
          : 'No pudimos resolver el identificador de esa cuenta.'
      );
    }
    targetUid = uData.uid;
    if (typeof uData.handle === 'string' && uData.handle) {
      targetHandle = sanitizeHandle(uData.handle);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No ')) throw error;
    if (error instanceof Error && error.message.startsWith('Tu ')) throw error;
    handleFirestoreError(error, OperationType.GET, usernamePath);
  }

  const modPath = `moderators/${targetUid}`;
  const modRef = doc(db, 'moderators', targetUid);
  const nowMs = Date.now();
  try {
    const existingSnap = await getDoc(modRef);
    if (existingSnap.exists()) {
      await updateDoc(modRef, {
        active: true,
        handle: targetHandle,
        handleKey: check.handleKey,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(modRef, {
        uid: targetUid,
        handle: targetHandle,
        handleKey: check.handleKey,
        active: true,
        role: 'moderator',
        grantedByUid: params.grantorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid: targetUid,
      handle: targetHandle,
      handleKey: check.handleKey,
      active: true,
      role: 'moderator',
      grantedByUid: params.grantorUid,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, modPath);
  }
}

export async function setDelegatedModeratorActiveRemote(params: {
  targetUid: string;
  active: boolean;
  handle: string;
  handleKey: string;
}): Promise<void> {
  const path = `moderators/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'moderators', params.targetUid), {
      active: params.active,
      handle: sanitizeHandle(params.handle),
      handleKey: params.handleKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeDelegatedModeratorRemote(
  targetUid: string
): Promise<void> {
  const path = `moderators/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'moderators', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
