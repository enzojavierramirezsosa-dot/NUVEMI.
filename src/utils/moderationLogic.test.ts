import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReportLockId,
  canModeratorResolveAppeal,
  computeModerationMetrics,
  createAppealDraft,
  createModerationReportDraft,
  DISCIPLINARY_MEASURES,
  evaluateAbuseAndDuplicates,
  filterModerationReports,
  getActiveUserEnforcement,
  getCategoryMeta,
  getEffectiveSanctionStatus,
  getMeasureMeta,
  getStatusMeta,
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  validateModeratorCandidateHandle,
} from './moderationLogic';
import type { DisciplinarySanction, ModerationAppeal } from '../types/zanderhub';

const nowMs = 1_800_000_000_000;

test('SDM catalog exposes all 10 categories, 5 statuses, and 6 disciplinary measures', () => {
  assert.equal(REPORT_CATEGORIES.length, 10);
  assert.equal(REPORT_STATUSES.length, 5);
  assert.equal(DISCIPLINARY_MEASURES.length, 6);

  assert.equal(getCategoryMeta('threats').defaultPriority, 'urgent');
  assert.equal(getCategoryMeta('privacy').defaultPriority, 'urgent');
  assert.equal(getCategoryMeta('spam').defaultPriority, 'low');
  assert.equal(getStatusMeta('needs_info').label, 'Requiere información');
  assert.equal(getMeasureMeta('content_removal').label, 'Retirada de contenido');
  assert.equal(getMeasureMeta('temp_restriction').requiresDuration, true);
});

test('createModerationReportDraft validates input, blocks self-reports and duplicates, and never auto-sanctions', () => {
  const selfReport = createModerationReportDraft(
    {
      reporterId: 'u1',
      reporterHandle: '@uno',
      targetType: 'post',
      targetId: 'post-1',
      postId: 'post-1',
      targetUid: 'u1',
      targetAuthorName: 'Uno',
      targetHandle: '@uno',
      targetPreview: 'Mi post',
      category: 'spam',
      description: 'Intento auto reportarme para probar',
    },
    [],
    nowMs
  );
  assert.equal(selfReport.report, null);
  assert.ok(selfReport.error?.includes('propia cuenta'));

  const shortDesc = createModerationReportDraft(
    {
      reporterId: 'u1',
      reporterHandle: '@uno',
      targetType: 'post',
      targetId: 'post-1',
      postId: 'post-1',
      targetUid: 'u2',
      targetAuthorName: 'Dos',
      targetHandle: '@dos',
      targetPreview: 'Post ajeno',
      category: 'harassment',
      description: 'malo',
    },
    [],
    nowMs
  );
  assert.equal(shortDesc.report, null);
  assert.ok(shortDesc.error?.includes('10 caracteres'));

  // Valid report from user against verified Emerald user keeps impartiality & starts pending
  const created = createModerationReportDraft(
    {
      reporterId: 'u1',
      reporterHandle: '@uno',
      targetType: 'post',
      targetId: 'post-1',
      postId: 'post-1',
      targetUid: 'u2',
      targetAuthorName: 'Dos',
      targetHandle: '@dos',
      targetVerifiedTier: 'emerald',
      targetPreview: 'Contenido ofensivo de estudio verificado',
      category: 'harassment',
      description: 'Ataques reiterados e insultos en la publicación.',
      evidenceNote: 'Captura #1 y comentarios directos',
    },
    [],
    nowMs
  );
  assert.equal(created.error, null);
  assert.ok(created.report);
  assert.equal(created.report?.status, 'pending');
  assert.equal(created.report?.decisionMeasure, undefined);
  assert.equal(created.report?.priority, 'high');
  assert.equal(created.report?.targetVerifiedTier, 'emerald');
  assert.ok(created.report?.caseCode.startsWith('#SDM-'));

  // Duplicate report on exact same target by same user is blocked
  const duplicate = createModerationReportDraft(
    {
      reporterId: 'u1',
      reporterHandle: '@uno',
      targetType: 'post',
      targetId: 'post-1',
      postId: 'post-1',
      targetUid: 'u2',
      targetAuthorName: 'Dos',
      targetHandle: '@dos',
      targetPreview: 'Contenido ofensivo de estudio verificado',
      category: 'spam',
      description: 'Segundo intento duplicado contra la misma publicación.',
    },
    [created.report!],
    nowMs + 5000
  );
  assert.equal(duplicate.report, null);
  assert.ok(duplicate.error?.includes('Ya enviaste'));

  // Deterministic lock ID fits Firestore ID rules
  const lockId = buildReportLockId('u1', 'post', 'post-1');
  assert.equal(lockId, 'u1_post_post-1');
});

test('evaluateAbuseAndDuplicates detects coordinated reports and abusive false reporters', () => {
  const reports = [
    createModerationReportDraft(
      {
        reporterId: 'r1',
        reporterHandle: '@r1',
        targetType: 'post',
        targetId: 'post-target',
        targetUid: 'victim',
        targetAuthorName: 'Victim',
        targetHandle: '@victim',
        targetPreview: 'Opinión normal sobre manga',
        category: 'spam',
        description: 'Primer reporte dentro de ventana coordinada.',
      },
      [],
      nowMs
    ).report!,
    createModerationReportDraft(
      {
        reporterId: 'r2',
        reporterHandle: '@r2',
        targetType: 'post',
        targetId: 'post-target',
        targetUid: 'victim',
        targetAuthorName: 'Victim',
        targetHandle: '@victim',
        targetPreview: 'Opinión normal sobre manga',
        category: 'spam',
        description: 'Segundo reporte dentro de ventana coordinada.',
      },
      [],
      nowMs + 60_000
    ).report!,
    createModerationReportDraft(
      {
        reporterId: 'r3',
        reporterHandle: '@r3',
        targetType: 'post',
        targetId: 'post-target',
        targetUid: 'victim',
        targetAuthorName: 'Victim',
        targetHandle: '@victim',
        targetPreview: 'Opinión normal sobre manga',
        category: 'spam',
        description: 'Tercer reporte dentro de ventana coordinada.',
      },
      [],
      nowMs + 120_000
    ).report!,
  ];

  // Mark 3 rejected reports from r1 on different targets to simulate false-report abuse
  const abused = [
    ...reports,
    { ...reports[0], id: 'rep-a', targetId: 'post-a', status: 'rejected' as const },
    { ...reports[0], id: 'rep-b', targetId: 'post-b', status: 'rejected' as const },
    { ...reports[0], id: 'rep-c', targetId: 'post-c', status: 'rejected' as const },
  ];

  const evalRes = evaluateAbuseAndDuplicates(abused);
  assert.equal(evalRes.targetReportCounts['post:post-target'], 3);
  assert.equal(
    evalRes.coordinatedTargetKeys.includes('post:post-target'),
    true
  );
  assert.deepEqual(evalRes.highFrequencyReporters, ['r1']);
});

test('sanction expiration, overturn, and active enforcement work accurately', () => {
  const tempRestrict: DisciplinarySanction = {
    id: 's-restrict',
    reportId: 'rep-1',
    caseCode: '#SDM-AAA11',
    targetUid: 'u2',
    targetHandle: '@dos',
    targetVerifiedTier: 'diamond',
    measure: 'temp_restriction',
    reason: 'Spam reiterado en comentarios.',
    category: 'spam',
    moderatorUid: 'admin-1',
    moderatorHandle: '@zanderhub',
    status: 'active',
    durationHours: 24,
    expiresAtMs: nowMs + 24 * 60 * 60 * 1000,
    createdAtMs: nowMs,
  };

  assert.equal(getEffectiveSanctionStatus(tempRestrict, nowMs + 1000), 'active');
  assert.equal(
    getEffectiveSanctionStatus(tempRestrict, nowMs + 25 * 60 * 60 * 1000),
    'expired'
  );

  const activeEnforcement = getActiveUserEnforcement([tempRestrict], nowMs + 1000);
  assert.equal(activeEnforcement.isRestricted, true);
  assert.equal(activeEnforcement.isSuspended, false);

  const expiredEnforcement = getActiveUserEnforcement(
    [tempRestrict],
    nowMs + 25 * 60 * 60 * 1000
  );
  assert.equal(expiredEnforcement.isRestricted, false);

  const permBan: DisciplinarySanction = {
    ...tempRestrict,
    id: 's-perm',
    measure: 'perm_suspension',
    expiresAtMs: undefined,
    status: 'active',
  };
  const suspendedEnforcement = getActiveUserEnforcement(
    [tempRestrict, permBan],
    nowMs + 1000
  );
  assert.equal(suspendedEnforcement.isSuspended, true);
  assert.equal(suspendedEnforcement.suspensionSanction?.id, 's-perm');

  const overturnedEnforcement = getActiveUserEnforcement(
    [{ ...permBan, status: 'overturned' }],
    nowMs + 1000
  );
  assert.equal(overturnedEnforcement.isSuspended, false);
});

test('computeModerationMetrics, filterModerationReports, and createAppealDraft work cleanly', () => {
  const rUrgent = createModerationReportDraft(
    {
      reporterId: 'u1',
      reporterHandle: '@uno',
      targetType: 'post',
      targetId: 'post-urgent',
      targetUid: 'u2',
      targetAuthorName: 'Dos',
      targetHandle: '@dos',
      targetPreview: 'Amenaza directa',
      category: 'threats',
      description: 'Amenaza grave contra integridad de usuario.',
    },
    [],
    nowMs - 2 * 60 * 60 * 1000
  ).report!;

  const rOldResolved = {
    ...createModerationReportDraft(
      {
        reporterId: 'u3',
        reporterHandle: '@tres',
        targetType: 'user',
        targetId: 'u4',
        targetUid: 'u4',
        targetAuthorName: 'Cuatro',
        targetHandle: '@cuatro',
        targetPreview: 'Perfil duplicado',
        category: 'impersonation',
        description: 'Suplantando cuenta conocida.',
      },
      [],
      nowMs - 20 * 24 * 60 * 60 * 1000
    ).report!,
    status: 'resolved' as const,
  };

  const sanction: DisciplinarySanction = {
    id: 's-1',
    reportId: rUrgent.id,
    caseCode: rUrgent.caseCode,
    targetUid: 'u2',
    targetHandle: '@dos',
    targetVerifiedTier: 'none',
    measure: 'temp_suspension',
    reason: 'Amenazas verificadas.',
    category: 'threats',
    moderatorUid: 'admin-1',
    moderatorHandle: '@zanderhub',
    status: 'active',
    createdAtMs: nowMs,
  };

  const appealRes = createAppealDraft(
    {
      sanction,
      appellantId: 'u2',
      appellantHandle: '@dos',
      reason: 'El comentario fue sacado de contexto y se refería a un personaje de ficción.',
      additionalInfo: 'Capturas del hilo completo de la reseña.',
    },
    [],
    nowMs + 5000
  );
  assert.equal(appealRes.error, null);
  assert.ok(appealRes.appeal);
  assert.equal(appealRes.appeal?.id, 'appeal_s-1');

  // Duplicate appeal blocked
  const dupAppeal = createAppealDraft(
    {
      sanction,
      appellantId: 'u2',
      appellantHandle: '@dos',
      reason: 'Segundo intento de apelación para probar bloqueo.',
    },
    [appealRes.appeal! as ModerationAppeal],
    nowMs + 9000
  );
  assert.equal(dupAppeal.appeal, null);

  const metrics = computeModerationMetrics(
    [rUrgent, rOldResolved],
    [appealRes.appeal!]
  );
  assert.equal(metrics.total, 2);
  assert.equal(metrics.pending, 1);
  assert.equal(metrics.resolved, 1);
  assert.equal(metrics.urgentOpen, 1);
  assert.equal(metrics.pendingAppeals, 1);

  const only24h = filterModerationReports([rUrgent, rOldResolved], {
    dateRange: '24h',
    nowMs,
  });
  assert.equal(only24h.length, 1);
  assert.equal(only24h[0].id, rUrgent.id);

  const searchByHandle = filterModerationReports([rUrgent, rOldResolved], {
    searchQuery: '@cuatro',
    nowMs,
  });
  assert.equal(searchByHandle.length, 1);
  assert.equal(searchByHandle[0].id, rOldResolved.id);
});

test('delegated moderator appeal impartiality and candidate handle validation work strictly', () => {
  const appeal = {
    originalModeratorUid: 'mod-delegado-1',
    status: 'pending' as const,
  };

  // Same delegated moderator cannot resolve their own sanction appeal
  const blockedSelf = canModeratorResolveAppeal(appeal, 'mod-delegado-1', false);
  assert.equal(blockedSelf.allowed, false);
  assert.ok(blockedSelf.reason?.includes('imparcialidad'));

  // Different delegated moderator can resolve it
  const otherMod = canModeratorResolveAppeal(appeal, 'mod-delegado-2', false);
  assert.equal(otherMod.allowed, true);

  // Creator always retains override review permission
  const creatorAllowed = canModeratorResolveAppeal(appeal, 'mod-delegado-1', true);
  assert.equal(creatorAllowed.allowed, true);

  // Handle validation rejects invalid handles & creator's own handle
  const bad = validateModeratorCandidateHandle('x', '@zanderhub');
  assert.ok(bad.error);
  const selfCreator = validateModeratorCandidateHandle('@ZanderHub', '@zanderhub');
  assert.ok(selfCreator.error);
  const validMod = validateModeratorCandidateHandle('  @ModManga_01 ', '@zanderhub');
  assert.equal(validMod.error, null);
  assert.equal(validMod.handle, '@modmanga_01');
  assert.equal(validMod.handleKey, 'modmanga_01');
});
