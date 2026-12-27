import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Flag,
  History,
  Lock,
  LogOut,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { auth } from '../firebase';
import type {
  DelegatedModerator,
  DisciplinaryMeasure,
  DisciplinarySanction,
  ModerationAppeal,
  ModerationAuditEntry,
  ModerationReport,
  ReportPriority,
  ReportStatus,
  UserProfile,
} from '../types/zanderhub';
import { isCreatorAccount } from '../utils/zanderLogic';
import {
  computeModerationMetrics,
  DISCIPLINARY_MEASURES,
} from '../utils/moderationLogic';
import {
  fetchUserProfile,
  signInWithGoogle,
  signOutFromZanderHub,
} from '../services/zanderFirestore';
import {
  checkIsActiveModeratorRemote,
  fetchAllAppealsForAdminRemote,
  fetchAllReportsForAdminRemote,
  fetchAllSanctionsForAdminRemote,
  fetchModerationAuditForAdminRemote,
  grantDelegatedModeratorRemote,
  listDelegatedModeratorsRemote,
  resolveAppealRemote,
  revokeDelegatedModeratorRemote,
  setDelegatedModeratorActiveRemote,
  submitAdditionalReportInfoRemote,
  submitAppealRemote,
  updateReportDecisionRemote,
} from '../services/moderationFirestore';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { ModerationDashboardView } from '../components/ModerationDashboardView';

type PortalTab = 'inbox' | 'appeals' | 'audit' | 'team';

export default function ModerationPortalApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [moderatorProfile, setModeratorProfile] = useState<UserProfile | null>(null);

  const [portalTab, setPortalTab] = useState<PortalTab>('inbox');
  const [loading, setLoading] = useState(false);
  const [isDelegatedMod, setIsDelegatedMod] = useState(false);
  const [adminReports, setAdminReports] = useState<ModerationReport[]>([]);
  const [adminSanctions, setAdminSanctions] = useState<DisciplinarySanction[]>([]);
  const [adminAppeals, setAdminAppeals] = useState<ModerationAppeal[]>([]);
  const [adminAudit, setAdminAudit] = useState<ModerationAuditEntry[]>([]);

  const [teamMembers, setTeamMembers] = useState<DelegatedModerator[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [candidateHandle, setCandidateHandle] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamFeedback, setTeamFeedback] = useState<string | null>(null);
  const [pendingRevokeMod, setPendingRevokeMod] =
    useState<DelegatedModerator | null>(null);
  const [revokingMod, setRevokingMod] = useState(false);

  const loadAdminConsoleData = useCallback(async (creatorAccess: boolean) => {
    setLoading(true);
    if (creatorAccess) setTeamLoading(true);
    try {
      const [repRes, sanRes, appRes, audRes, teamRes] = await Promise.allSettled([
        fetchAllReportsForAdminRemote(),
        fetchAllSanctionsForAdminRemote(),
        fetchAllAppealsForAdminRemote(),
        fetchModerationAuditForAdminRemote(),
        creatorAccess ? listDelegatedModeratorsRemote() : Promise.resolve([]),
      ]);
      if (repRes.status === 'fulfilled') setAdminReports(repRes.value);
      if (sanRes.status === 'fulfilled') setAdminSanctions(sanRes.value);
      if (appRes.status === 'fulfilled') setAdminAppeals(appRes.value);
      if (audRes.status === 'fulfilled') setAdminAudit(audRes.value);
      if (creatorAccess && teamRes.status === 'fulfilled') {
        setTeamMembers(teamRes.value);
      }
    } finally {
      setLoading(false);
      setTeamLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setModeratorProfile(null);
        setIsDelegatedMod(false);
        setAdminReports([]);
        setAdminSanctions([]);
        setAdminAppeals([]);
        setAdminAudit([]);
        setTeamMembers([]);
        setAuthReady(true);
        return;
      }

      const creator = isCreatorAccount(user.email);
      let delegated = false;
      if (!creator) {
        delegated = await checkIsActiveModeratorRemote(user.uid);
      }
      setIsDelegatedMod(delegated);

      try {
        const fetched = await fetchUserProfile(user.uid);
        setModeratorProfile(
          fetched ?? {
            uid: user.uid,
            email: user.email ?? '',
            name: user.displayName || 'Moderación Nuvemi',
            handle: creator ? '@nuvemi' : '@moderador',
            bio: '',
            avatarId: 'zander',
            verifiedTier: creator ? 'creator' : 'none',
            joinedLabel: 'Moderación',
            onboardingCompleted: true,
          }
        );
      } catch {
        setModeratorProfile({
          uid: user.uid,
          email: user.email ?? '',
          name: user.displayName || 'Moderación Nuvemi',
          handle: creator ? '@nuvemi' : '@moderador',
          bio: '',
          avatarId: 'zander',
          verifiedTier: creator ? 'creator' : 'none',
          joinedLabel: 'Moderación',
          onboardingCompleted: true,
        });
      }

      if (creator || delegated) {
        void loadAdminConsoleData(creator);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadAdminConsoleData]);

  const metrics = useMemo(
    () => computeModerationMetrics(adminReports, adminAppeals),
    [adminReports, adminAppeals]
  );

  const openReportsCount = metrics.pending + metrics.reviewing + metrics.needsInfo;

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch {
      setAuthError('No pudimos iniciar sesión con Google. Inténtalo nuevamente.');
    } finally {
      setAuthLoading(false);
    }
  };

  const isCreator = isCreatorAccount(firebaseUser?.email);
  const isAuthorizedMod = isCreator || isDelegatedMod;

  const handleSaveReportDecision = async (params: {
    report: ModerationReport;
    nextStatus: ReportStatus;
    nextPriority: ReportPriority;
    measure: DisciplinaryMeasure;
    durationHours?: number;
    infoRequestMessage?: string;
    decisionNote?: string;
    flaggedAbuse?: boolean;
  }): Promise<string | null> => {
    if (!firebaseUser || !isAuthorizedMod) {
      return 'No tienes permisos de moderación.';
    }
    const modHandle = moderatorProfile?.handle || '@moderador';
    try {
      const result = await updateReportDecisionRemote({
        ...params,
        moderatorUid: firebaseUser.uid,
        moderatorHandle: modHandle,
      });

      setAdminReports((prev) =>
        prev.map((r) => (r.id === result.updatedReport.id ? result.updatedReport : r))
      );
      if (result.createdSanction) {
        const created = result.createdSanction;
        setAdminSanctions((prev) => [created, ...prev]);
      }
      setAdminAudit((prev) => [result.auditEntry, ...prev]);
      return null;
    } catch {
      return 'No pudimos guardar la decisión en Firestore. Verifica tu conexión.';
    }
  };

  const handleResolveAppeal = async (params: {
    appeal: ModerationAppeal;
    decision: 'approved' | 'rejected';
    resolutionNote: string;
  }): Promise<string | null> => {
    if (!firebaseUser || !isAuthorizedMod) {
      return 'No tienes permisos de moderación.';
    }
    const reviewerHandle = moderatorProfile?.handle || '@moderador';
    try {
      const result = await resolveAppealRemote({
        ...params,
        reviewerUid: firebaseUser.uid,
        reviewerHandle,
      });

      setAdminAppeals((prev) =>
        prev.map((a) => (a.id === result.updatedAppeal.id ? result.updatedAppeal : a))
      );
      if (params.decision === 'approved') {
        setAdminSanctions((prev) =>
          prev.map((s) =>
            s.id === params.appeal.sanctionId
              ? {
                  ...s,
                  status: 'overturned',
                  overturnedAtMs: result.updatedAppeal.resolvedAtMs,
                  overturnedByUid: firebaseUser.uid,
                }
              : s
          )
        );
      }
      setAdminAudit((prev) => [result.auditEntry, ...prev]);
      return null;
    } catch {
      return 'No pudimos resolver la apelación en este momento.';
    }
  };

  const handleGrantModeratorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isCreator || teamBusy) return;
    setTeamBusy(true);
    setTeamError(null);
    setTeamFeedback(null);
    try {
      const granted = await grantDelegatedModeratorRemote({
        rawHandle: candidateHandle,
        grantorUid: firebaseUser.uid,
        creatorHandle: moderatorProfile?.handle,
      });
      setTeamMembers((prev) => [
        granted,
        ...prev.filter((m) => m.uid !== granted.uid),
      ]);
      setCandidateHandle('');
      setTeamFeedback(`${granted.handle} ahora tiene acceso activo al panel SDM.`);
    } catch (err) {
      setTeamError(
        err instanceof Error
          ? err.message
          : 'No pudimos designar a este usuario como moderador.'
      );
    } finally {
      setTeamBusy(false);
    }
  };

  const handleToggleModeratorActive = async (member: DelegatedModerator) => {
    if (!isCreator || teamBusy) return;
    const nextActive = !member.active;
    setTeamBusy(true);
    setTeamError(null);
    setTeamFeedback(null);
    try {
      await setDelegatedModeratorActiveRemote({
        targetUid: member.uid,
        active: nextActive,
        handle: member.handle,
        handleKey: member.handleKey,
      });
      setTeamMembers((prev) =>
        prev.map((m) =>
          m.uid === member.uid
            ? { ...m, active: nextActive, updatedAtMs: Date.now() }
            : m
        )
      );
      setTeamFeedback(
        nextActive
          ? `Acceso reactivado para ${member.handle}.`
          : `Acceso pausado temporalmente para ${member.handle}.`
      );
    } catch {
      setTeamError('No pudimos actualizar el estado de este moderador.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleConfirmRevokeModerator = async () => {
    if (!isCreator || !pendingRevokeMod || revokingMod) return;
    setRevokingMod(true);
    setTeamError(null);
    setTeamFeedback(null);
    try {
      await revokeDelegatedModeratorRemote(pendingRevokeMod.uid);
      const removedHandle = pendingRevokeMod.handle;
      setTeamMembers((prev) =>
        prev.filter((m) => m.uid !== pendingRevokeMod.uid)
      );
      setPendingRevokeMod(null);
      setTeamFeedback(`Se revocó el rol de moderación a ${removedHandle}.`);
    } catch {
      setTeamError('No pudimos revocar los permisos de este moderador.');
    } finally {
      setRevokingMod(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <ShieldAlert className="w-10 h-10 text-[#C084FC] animate-pulse" />
          <p className="text-sm text-slate-300">Cargando consola Nuvemi SDM...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#151422] border border-[#27243D] p-7 space-y-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
              alt="Logo Nuvemi"
              className="w-11 h-11 rounded-xl object-cover border border-[#A855F7]/40 shrink-0"
            />
            <div>
              <h1 className="text-lg font-bold text-white">Nuvemi SDM</h1>
              <p className="text-xs text-[#C084FC] font-medium">
                Consola independiente de moderación
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-4 space-y-1.5 text-xs text-slate-300 leading-relaxed">
            <p className="font-semibold text-white">Acceso exclusivo de administración</p>
            <p>
              Este portal opera separado de la comunidad para gestionar denuncias, investigaciones imparciales, medidas disciplinarias, apelaciones y auditoría.
            </p>
          </div>

          {authError && (
            <p className="text-xs text-rose-400" role="alert">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleSignIn}
            className="w-full min-h-[46px] rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white font-bold text-sm transition-colors"
          >
            {authLoading ? 'Conectando...' : 'Iniciar sesión con Google'}
          </button>

          <div className="pt-2 border-t border-white/10 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[#C084FC] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a Nuvemi</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthorizedMod) {
    return (
      <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#151422] border border-rose-500/40 p-7 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">
                Acceso restringido al equipo de moderación
              </h1>
              <p className="text-xs text-slate-400 truncate">
                {firebaseUser.email}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Esta consola externa está reservada únicamente para cuentas autorizadas de moderación de Nuvemi.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <a
              href="/"
              className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ir a Nuvemi</span>
            </a>
            <button
              type="button"
              onClick={() => void signOutFromZanderHub()}
              className="min-h-[42px] px-4 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-rose-400/50 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cambiar cuenta</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const effectiveProfile: UserProfile = moderatorProfile ?? {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? '',
    name: firebaseUser.displayName || 'Moderación Nuvemi',
    handle: isCreator ? '@nuvemi' : '@moderador',
    bio: '',
    avatarId: 'zander',
    verifiedTier: isCreator ? 'creator' : 'none',
    joinedLabel: 'Moderación',
    onboardingCompleted: true,
  };

  const activeDelegatedCount = teamMembers.filter((m) => m.active).length;

  return (
    <div className="min-h-screen bg-[#09090F] text-slate-100 flex flex-col lg:flex-row">
      {/* Standalone Portal Left Sidebar */}
      <aside className="lg:w-64 lg:shrink-0 bg-[#100F1A] border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col justify-between">
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
                alt="Logo Nuvemi"
                className="w-9 h-9 rounded-xl object-cover border border-[#A855F7]/40 shrink-0"
              />
              <div className="min-w-0">
                <span className="block text-sm font-bold text-white truncate">
                  Nuvemi SDM
                </span>
                <span className="block text-[11px] text-[#C084FC] truncate">
                  Consola externa
                </span>
              </div>
            </div>
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>

          <nav
            aria-label="Navegación de consola SDM"
            className={`grid ${isCreator ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} lg:grid-cols-1 gap-1.5`}
          >
            <button
              type="button"
              onClick={() => setPortalTab('inbox')}
              aria-current={portalTab === 'inbox' ? 'page' : undefined}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                portalTab === 'inbox'
                  ? 'bg-[#A855F7]/15 text-[#C084FC]'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Flag className="w-4 h-4 shrink-0" />
                <span className="truncate">Casos</span>
              </span>
              {openReportsCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[#7C3AED] text-white font-bold">
                  {openReportsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPortalTab('appeals')}
              aria-current={portalTab === 'appeals' ? 'page' : undefined}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                portalTab === 'appeals'
                  ? 'bg-[#A855F7]/15 text-[#C084FC]'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Scale className="w-4 h-4 shrink-0" />
                <span className="truncate">Apelaciones</span>
              </span>
              {metrics.pendingAppeals > 0 && (
                <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[#7C3AED] text-white font-bold">
                  {metrics.pendingAppeals}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPortalTab('audit')}
              aria-current={portalTab === 'audit' ? 'page' : undefined}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                portalTab === 'audit'
                  ? 'bg-[#A855F7]/15 text-[#C084FC]'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <History className="w-4 h-4 shrink-0" />
                <span className="truncate">Auditoría</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400">
                {adminAudit.length}
              </span>
            </button>

            {isCreator && (
              <button
                type="button"
                onClick={() => setPortalTab('team')}
                aria-current={portalTab === 'team' ? 'page' : undefined}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                  portalTab === 'team'
                    ? 'bg-[#A855F7]/15 text-[#C084FC]'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="truncate">Equipo</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  {activeDelegatedCount}
                </span>
              </button>
            )}
          </nav>

          {/* Compact 6-level disciplinary scale reference */}
          <div className="hidden lg:block rounded-xl bg-[#09090F] border border-white/8 p-3.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Escala disciplinaria
            </p>
            <ul className="space-y-1.5 text-[11px] text-slate-300">
              {DISCIPLINARY_MEASURES.map((m) => (
                <li key={m.id} className="leading-snug">
                  <span className="font-semibold text-white">{m.label}:</span>{' '}
                  <span className="text-slate-400">{m.application}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2.5 text-xs">
          <div className="min-w-0">
            <p className="font-bold text-white truncate">{effectiveProfile.handle}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {firebaseUser.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#151422] hover:bg-[#1F1D33] border border-[#27243D] text-[11px] font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Nuvemi</span>
            </a>
            <button
              type="button"
              onClick={() => void signOutFromZanderHub()}
              aria-label="Cerrar sesión de consola"
              className="min-h-[36px] px-2.5 rounded-lg bg-[#151422] hover:bg-rose-500/15 border border-[#27243D] hover:border-rose-500/40 text-[11px] font-semibold text-slate-300 hover:text-rose-300 inline-flex items-center justify-center gap-1 transition-colors"
            >
              <LogOut className="w-3 h-3" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Independent Moderation Workspace */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl">
        <div className="mb-4 flex items-center justify-end lg:hidden">
          <button
            type="button"
            onClick={() => void loadAdminConsoleData(isCreator)}
            disabled={loading}
            className="min-h-[38px] px-3 rounded-xl bg-[#151422] border border-[#27243D] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {portalTab === 'team' && isCreator ? (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#C084FC]" />
                  <span>Equipo de moderación delegada</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Designa moderadores por su @usuario para revisar denuncias y apelar casos imparcialmente sin exponer correos privados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadAdminConsoleData(true)}
                disabled={teamLoading}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#151422] border border-[#27243D] hover:border-[#A855F7]/50 text-xs font-semibold text-slate-200 transition-colors"
              >
                {teamLoading ? 'Actualizando...' : 'Actualizar equipo'}
              </button>
            </div>

            {/* Appoint Moderator Form */}
            <section
              aria-label="Designar moderador delegado"
              className="rounded-2xl bg-[#151422] border border-[#27243D] p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-white">
                Agregar o reactivar moderador
              </h3>
              <form
                onSubmit={handleGrantModeratorSubmit}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <label htmlFor="mod-candidate-handle" className="sr-only">
                  Usuario a designar como moderador
                </label>
                <input
                  id="mod-candidate-handle"
                  type="text"
                  value={candidateHandle}
                  onChange={(e) => {
                    setCandidateHandle(e.target.value);
                    if (teamError) setTeamError(null);
                  }}
                  placeholder="@usuario registrado (ej. @yuki_sensei)"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
                />
                <button
                  type="submit"
                  disabled={teamBusy || candidateHandle.trim().length < 2}
                  className="min-h-[44px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{teamBusy ? 'Guardando...' : 'Designar moderador'}</span>
                </button>
              </form>
              {teamError && (
                <p className="text-xs text-rose-400" role="alert">
                  {teamError}
                </p>
              )}
              {teamFeedback && (
                <p className="text-xs text-emerald-400" role="status">
                  {teamFeedback}
                </p>
              )}
            </section>

            {/* Delegated Moderators List */}
            <section
              aria-label="Lista de moderadores delegados"
              className="rounded-2xl bg-[#151422] border border-[#27243D] overflow-hidden"
            >
              {teamMembers.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Users className="w-8 h-8 text-[#C084FC] mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    Sin moderadores delegados todavía
                  </p>
                  <p className="text-xs text-slate-400">
                    Por ahora solo la cuenta creadora principal administra los casos SDM. Usa el formulario superior para añadir moderadores de confianza.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {teamMembers.map((member) => (
                    <div
                      key={member.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">
                            {member.handle}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              member.active ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            · {member.active ? 'Acceso activo' : 'Acceso pausado'}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-400 truncate">
                          ID: {member.uid}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={teamBusy}
                          onClick={() => void handleToggleModeratorActive(member)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          {member.active ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5 text-amber-300" />
                              <span>Pausar</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Reactivar</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={teamBusy}
                          onClick={() => setPendingRevokeMod(member)}
                          aria-label={`Revocar permisos de ${member.handle}`}
                          className="min-h-[38px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Revocar</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <ModerationDashboardView
            profile={effectiveProfile}
            isAuthorizedModerator={isAuthorizedMod}
            loading={loading}
            myReports={[]}
            mySanctions={[]}
            myAppeals={[]}
            adminReports={adminReports}
            adminSanctions={adminSanctions}
            adminAppeals={adminAppeals}
            adminAudit={adminAudit}
            onSubmitAdditionalInfo={submitAdditionalReportInfoRemote.bind(null) as never}
            onSaveReportDecision={handleSaveReportDecision}
            onSubmitAppeal={async (appeal) => {
              await submitAppealRemote(appeal);
              return null;
            }}
            onResolveAppeal={handleResolveAppeal}
            onRefreshData={() => void loadAdminConsoleData(isCreator)}
            controlledAdminTab={portalTab === 'team' ? 'inbox' : portalTab}
            onSelectAdminTab={(t) => {
              if (t === 'inbox' || t === 'appeals' || t === 'audit') {
                setPortalTab(t);
              }
            }}
            hideAdminTabs
          />
        )}
      </main>

      <ConfirmDeleteModal
        isOpen={pendingRevokeMod !== null}
        title="¿Revocar acceso de moderación?"
        description="Esta cuenta dejará de tener acceso inmediato al panel independiente SDM y a la gestión de denuncias."
        previewText={pendingRevokeMod?.handle}
        confirmLabel="Revocar acceso"
        deleting={revokingMod}
        onCancel={() => {
          if (!revokingMod) setPendingRevokeMod(null);
        }}
        onConfirm={() => void handleConfirmRevokeModerator()}
      />
    </div>
  );
}
