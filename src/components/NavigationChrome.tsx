import React from 'react';
import {
  Bell,
  BookOpen,
  FileText,
  Home,
  PenSquare,
  Search,
  Shield,
  User,
  X,
} from 'lucide-react';
import type { AppTab, FeedMode, MangaSeries, UserPreferences } from '../types/zanderhub';
import { getReadingProgressPercent } from '../utils/zanderLogic';
import { MangaCoverCard } from './MangaArtwork';
import { PWAInstallButton } from './PWAInstallButton';

interface MobileHeaderProps {
  searchOpen: boolean;
  searchQuery: string;
  onToggleSearch: () => void;
  onChangeSearch: (q: string) => void;
  onSelectFeed: () => void;
}

export const TopAppBar: React.FC<MobileHeaderProps> = ({
  searchOpen,
  searchQuery,
  onToggleSearch,
  onChangeSearch,
  onSelectFeed,
}) => {
  return (
    <header className="sticky top-0 z-30 zander-header-glow border-b border-white/10 pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onSelectFeed}
          className="inline-flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7] rounded-lg"
        >
          <img
            src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
            alt="Logo Nuvemi"
            className="w-8 h-8 rounded-lg object-cover border border-[#A855F7]/40 shrink-0"
          />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap">
            <span className="text-white">Nuvem</span>
            <span className="text-[#C084FC]">i</span>
          </span>
        </button>

        {/* Desktop inline search */}
        <div className="hidden lg:flex items-center flex-1 max-w-md mx-6">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="desktop-search-input" className="sr-only">
              Buscar publicaciones, hashtags o mangas
            </label>
            <input
              id="desktop-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Buscar en Comunidad o Biblioteca..."
              className="w-full min-h-[40px] pl-10 pr-4 rounded-xl bg-[#0E0D16]/85 border border-[#2E2A48] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
            />
          </div>
        </div>

        {/* Mobile quick actions & install prompt */}
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={onToggleSearch}
            aria-label={searchOpen ? 'Cerrar búsqueda' : 'Buscar'}
            aria-expanded={searchOpen}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
          >
            {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Expandable mobile search bar */}
      {searchOpen && (
        <div className="lg:hidden px-4 pb-3">
          <label htmlFor="mobile-search-input" className="sr-only">
            Buscar publicaciones o mangas
          </label>
          <input
            id="mobile-search-input"
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Buscar #hashtags, usuarios o mangas..."
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
          />
        </div>
      )}
    </header>
  );
};

interface TopSegmentedSwitcherProps {
  feedMode: FeedMode;
  onSelectComunidad: () => void;
  onSelectSiguiendo: () => void;
}

export const TopSegmentedSwitcher: React.FC<TopSegmentedSwitcherProps> = ({
  feedMode,
  onSelectComunidad,
  onSelectSiguiendo,
}) => {
  const isFollowing = feedMode === 'following';
  const isComunidad = !isFollowing;

  return (
    <div
      className="grid grid-cols-2 border-b border-white/10 mb-4"
      role="tablist"
      aria-label="Vistas del feed"
    >
      <button
        type="button"
        role="tab"
        aria-selected={isComunidad}
        onClick={onSelectComunidad}
        className={`min-h-[44px] text-sm font-semibold transition-colors relative whitespace-nowrap ${
          isComunidad ? 'text-[#C084FC]' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        Comunidad
        {isComunidad && (
          <span className="absolute bottom-0 inset-x-4 h-[2.5px] bg-[#7C3AED] rounded-full" />
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={isFollowing}
        onClick={onSelectSiguiendo}
        className={`min-h-[44px] text-sm font-semibold transition-colors relative whitespace-nowrap ${
          isFollowing ? 'text-[#C084FC]' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        Siguiendo
        {isFollowing && (
          <span className="absolute bottom-0 inset-x-4 h-[2.5px] bg-[#7C3AED] rounded-full" />
        )}
      </button>
    </div>
  );
};

interface NavRailProps {
  activeTab: AppTab;
  unreadAlerts: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenComposer: () => void;
}

export const DesktopNavRail: React.FC<NavRailProps> = ({
  activeTab,
  unreadAlerts,
  onSelectTab,
  onOpenComposer,
}) => {
  const navItems: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'feed', label: 'Feed', icon: Home },
    { id: 'library', label: 'Biblioteca', icon: BookOpen },
    { id: 'alerts', label: 'Alertas', icon: Bell, badge: unreadAlerts },
    { id: 'profile', label: 'Perfil', icon: User },
  ];

  return (
    <aside className="hidden lg:flex flex-col gap-3 sticky top-20 self-start">
      <nav
        aria-label="Navegación principal"
        className="rounded-2xl bg-[#151422] border border-[#27243D] p-3 space-y-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[#A855F7]/15 text-[#C084FC]'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="inline-flex items-center gap-3">
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="text-xs font-mono tabular-nums font-bold px-2 py-0.5 rounded-md bg-[#7C3AED] text-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenComposer}
        className="w-full min-h-[48px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#7C3AED]/20"
      >
        <PenSquare className="w-4 h-4" />
        Nueva publicación
      </button>
    </aside>
  );
};

interface RightDiscoveryRailProps {
  trending: { tag: string; count: number }[];
  preferences: UserPreferences;
  activeHashtag: string | null;
  spotlightManga?: MangaSeries;
  onSelectHashtag: (tag: string) => void;
  onOpenReader: (mangaId: string) => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
}

export const RightDiscoveryRail: React.FC<RightDiscoveryRailProps> = ({
  trending,
  preferences,
  activeHashtag,
  spotlightManga,
  onSelectHashtag,
  onOpenReader,
  onOpenPrivacyPolicy,
  onOpenTerms,
}) => {
  return (
    <aside className="hidden lg:flex flex-col gap-4 sticky top-20 self-start">
      {spotlightManga && (
        <section
          aria-label="Lectura actual"
          className="rounded-2xl bg-[#151422] border border-[#27243D] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Seguir leyendo</h2>
            <span className="text-xs font-mono tabular-nums text-[#C084FC]">
              {spotlightManga.currentPage}/{spotlightManga.totalPages}
            </span>
          </div>

          <div className="flex gap-3 items-center">
            <div className="w-14 aspect-[3/4] rounded-lg overflow-hidden shrink-0 bg-[#0E0D16]">
              <MangaCoverCard manga={spotlightManga} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold text-white leading-snug line-clamp-2">
                {spotlightManga.title}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {spotlightManga.chapterLabel}
              </p>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#0E0D16] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7C3AED]"
              style={{
                width: `${getReadingProgressPercent(
                  spotlightManga.currentPage,
                  spotlightManga.totalPages
                )}%`,
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenReader(spotlightManga.id)}
            className="w-full min-h-[42px] rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-slate-100 hover:text-white text-xs font-bold transition-colors"
          >
            Abrir lector en página {spotlightManga.currentPage}
          </button>
        </section>
      )}

      <section
        aria-label="Temas en tendencia"
        className="rounded-2xl bg-[#151422] border border-[#27243D] p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white">Tendencias Anime</h2>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {preferences.interests.length} gustos activos
          </span>
        </div>
        {trending.length === 0 ? (
          <p className="text-xs text-slate-400 leading-relaxed">
            Los #hashtags aparecerán cuando alguien publique.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {trending.map((item) => {
              const isActive =
                activeHashtag?.toLowerCase() === item.tag.toLowerCase();
              return (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => onSelectHashtag(item.tag)}
                  className={`w-full min-h-[42px] py-2 flex items-center justify-between text-left transition-colors ${
                    isActive ? 'text-[#C084FC]' : 'text-slate-200 hover:text-[#C084FC]'
                  }`}
                >
                  <span className="text-sm font-semibold truncate">{item.tag}</span>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {item.count} {item.count === 1 ? 'post' : 'posts'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {(onOpenTerms || onOpenPrivacyPolicy) && (
        <div className="px-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {onOpenTerms && (
              <button
                type="button"
                onClick={onOpenTerms}
                className="min-h-[36px] inline-flex items-center gap-1.5 text-slate-400 hover:text-[#C084FC] transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#C084FC]/80" />
                <span>Términos y Condiciones</span>
              </button>
            )}
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                onClick={onOpenPrivacyPolicy}
                className="min-h-[36px] inline-flex items-center gap-1.5 text-slate-400 hover:text-[#C084FC] transition-colors"
              >
                <Shield className="w-3.5 h-3.5 text-[#C084FC]/80" />
                <span>Privacidad</span>
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500">v1.0</span>
        </div>
      )}
    </aside>
  );
};

export const MobileBottomNav: React.FC<NavRailProps> = ({
  activeTab,
  unreadAlerts,
  onSelectTab,
  onOpenComposer,
}) => {
  return (
    <nav
      aria-label="Barra de navegación inferior"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#100F1A]/95 backdrop-blur-md border-t border-white/10 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-[60px] items-center max-w-lg mx-auto">
        <button
          type="button"
          onClick={() => onSelectTab('feed')}
          aria-current={activeTab === 'feed' ? 'page' : undefined}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'feed' ? 'text-[#C084FC]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Feed</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('library')}
          aria-current={activeTab === 'library' ? 'page' : undefined}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'library'
              ? 'text-[#C084FC]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span>Biblioteca</span>
        </button>

        <button
          type="button"
          onClick={onOpenComposer}
          aria-label="Crear publicación"
          className="h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-300 hover:text-[#C084FC] transition-colors"
        >
          <PenSquare className="w-5 h-5" />
          <span>Post</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('alerts')}
          aria-current={activeTab === 'alerts' ? 'page' : undefined}
          className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'alerts'
              ? 'text-[#C084FC]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <Bell className="w-5 h-5" />
            {unreadAlerts > 0 && (
              <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#7C3AED] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadAlerts}
              </span>
            )}
          </div>
          <span>Alertas</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'profile'
              ? 'text-[#C084FC]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <User className="w-5 h-5" />
          <span>Perfil</span>
        </button>
      </div>
    </nav>
  );
};
