import { useEffect, useState, type ReactNode } from 'react';
import { Globe, Moon, Plus, Settings, Sun } from 'lucide-react';
import type { AppLocale } from '../types/navigation';
import { UI_TEXT } from '../data/iberia';
import type { SidebarTab } from './SidebarPanel';
import {
  CompassNorthIcon,
  HighwayA1Icon,
  LayersColorIcon,
  Map2DIcon,
  Map3DIcon,
  TargetCenterIcon,
  TrafficWarningIcon,
  VoiceColorIcon,
} from './CockpitIcons';

interface AutoLauncherDockProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  alertCount: number;
  locale: AppLocale;
  onLocaleChange: (loc: AppLocale) => void;
  isDark: boolean;
  onToggleDark: () => void;
  onOpenReport: () => void;
  onOpenSettings: () => void;
  isNavigating: boolean;
  trafficEnabled: boolean;
  onToggleTraffic: () => void;
  is3D: boolean;
  onToggle3D: () => void;
  onRecenterCar: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
}

function formatHeadUnitClock(locale: AppLocale): string {
  try {
    return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-PT' : 'es-ES', {
      timeZone: locale === 'pt' ? 'Europe/Lisbon' : 'Europe/Madrid',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
}

export function AutoLauncherDock({
  activeTab,
  onTabChange,
  alertCount,
  locale,
  onLocaleChange,
  isDark,
  onToggleDark,
  onOpenReport,
  onOpenSettings,
  isNavigating,
  trafficEnabled,
  onToggleTraffic,
  is3D,
  onToggle3D,
  onRecenterCar,
  voiceEnabled,
  onToggleVoice,
}: AutoLauncherDockProps) {
  const [clockText, setClockText] = useState(() => formatHeadUnitClock(locale));
  const copy = UI_TEXT[locale];

  useEffect(() => {
    setClockText(formatHeadUnitClock(locale));
    const timer = window.setInterval(() => {
      setClockText(formatHeadUnitClock(locale));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [locale]);

  const planningItems: Array<{
    id: SidebarTab;
    label: string;
    renderIcon: () => ReactNode;
    badge?: number;
  }> = [
    {
      id: 'routes',
      label: copy.routesTab,
      renderIcon: () => <HighwayA1Icon className="h-6 w-6 shrink-0" />,
    },
    {
      id: 'alerts',
      label: copy.alertsTab,
      renderIcon: () => <TrafficWarningIcon className="h-6 w-6 shrink-0" />,
      badge: alertCount,
    },
    {
      id: 'iberia',
      label: copy.iberiaTab,
      renderIcon: () => <CompassNorthIcon className="h-6 w-6 shrink-0" />,
    },
  ];

  const drivingItems: Array<{
    id: string;
    label: string;
    renderIcon: () => ReactNode;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'layers',
      label: locale === 'pt' ? 'Camadas' : 'Capas',
      renderIcon: () => <LayersColorIcon className="h-6 w-6 shrink-0" />,
      active: trafficEnabled,
      onClick: onToggleTraffic,
    },
    {
      id: '3d',
      label: is3D ? '3D' : '2D',
      renderIcon: () =>
        is3D ? (
          <Map3DIcon className="h-6 w-6 shrink-0" />
        ) : (
          <Map2DIcon className="h-6 w-6 shrink-0" />
        ),
      active: is3D,
      onClick: onToggle3D,
    },
    {
      id: 'center',
      label: locale === 'pt' ? 'Centrar' : 'Centrar',
      renderIcon: () => <TargetCenterIcon className="h-6 w-6 shrink-0" />,
      active: false,
      onClick: onRecenterCar,
    },
    {
      id: 'voice',
      label: locale === 'pt' ? 'Voz' : 'Voz',
      renderIcon: () => (
        <VoiceColorIcon enabled={voiceEnabled} className="h-6 w-6 shrink-0" />
      ),
      active: voiceEnabled,
      onClick: onToggleVoice,
    },
  ];

  return (
    <aside
      aria-label="AutoLauncher Cockpit Dock"
      className="hidden lg:flex w-[86px] shrink-0 flex-col justify-between border-r border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#080B12] px-2 py-3 select-none z-25"
    >
      {/* Top Digital Cockpit Clock & Primary App Tiles */}
      <div className="flex flex-col items-center gap-3">
        <div className="w-full rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111724] px-1.5 py-2 text-center shadow-xs">
          <div className="font-mono text-[15px] font-bold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
            {clockText}
          </div>
          <div className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            {locale === 'pt' ? 'LIS · PT' : 'MAD · ES'}
          </div>
        </div>

        {!isNavigating ? (
          <nav className="flex w-full flex-col gap-2" aria-label="Launcher Apps">
            {planningItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative flex min-h-[64px] w-full flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500 bg-[#101828] text-white shadow-md ring-1 ring-sky-500/40'
                      : 'border-white/[0.08] bg-[#101622] text-slate-300 hover:bg-[#161F30] hover:text-white'
                  }`}
                >
                  {item.renderIcon()}
                  <span className="font-display text-[11px] font-semibold leading-none tracking-tight truncate max-w-full">
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute top-1.5 right-1.5 font-mono text-[10px] font-bold text-amber-400 tabular-nums leading-none">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        ) : (
          <nav className="flex w-full flex-col gap-2" aria-label="Controlos de Condução">
            {drivingItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-pressed={item.id !== 'center' ? item.active : undefined}
                className={`relative flex min-h-[64px] w-full flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 transition-colors cursor-pointer ${
                  item.active
                    ? 'border-sky-500 bg-[#101828] text-white shadow-md ring-1 ring-sky-500/40'
                    : 'border-white/[0.08] bg-[#101622] text-slate-300 hover:bg-[#161F30] hover:text-white'
                }`}
              >
                {item.renderIcon()}
                <span className="font-display text-[11px] font-semibold leading-none tracking-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            ))}
          </nav>
        )}
      </div>

      {/* Bottom Head-Unit Utility Keys */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onOpenReport}
          title={copy.reportAlert}
          className="flex min-h-[50px] w-full flex-col items-center justify-center gap-1 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-colors shadow-sm cursor-pointer"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
          <span className="font-display text-[10px] font-bold leading-none">
            Alerta
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={locale === 'pt' ? 'Definições' : 'Ajustes'}
          aria-label={locale === 'pt' ? 'Definições' : 'Ajustes'}
          className="flex min-h-[48px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111724] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer"
        >
          <Settings className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <span className="font-display text-[10px] font-semibold leading-none">
            {locale === 'pt' ? 'Definições' : 'Ajustes'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleDark}
          title={isDark ? copy.dayMode : copy.nightMode}
          className="flex h-10 w-full items-center justify-center rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111724] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer"
        >
          {isDark ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-slate-600" />
          )}
        </button>

        {!isNavigating && (
          <button
            type="button"
            onClick={() => onLocaleChange(locale === 'pt' ? 'es' : 'pt')}
            title={
              locale === 'pt'
                ? 'Mudar idioma para Espanhol'
                : 'Cambiar idioma a Portugués'
            }
            className="flex h-10 w-full items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111724] font-mono text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>{locale.toUpperCase()}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
