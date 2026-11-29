import {
  ClipboardList,
  GitBranch,
  LayoutDashboard,
  MessageSquare,
  ShieldAlert,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import type { Incident, Property } from '../../shared/types';
import { useViewMode } from './ViewModeContext';

export type WorkspaceView =
  | 'command'
  | 'desk'
  | 'technician'
  | 'graph'
  | 'predictive'
  | 'owner'
  | 'ops';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  incidents: Incident[];
  properties: Property[];
  selectedIncidentId: string | null;
  onSelectIncident: (incidentId: string) => void;
  clustersCount: number;
  ownerRiskCount: number;
  tribalMemoryCount: number;
  openWorkOrdersCount?: number;
}

const STATUS_LABEL: Record<Incident['status'], string> = {
  intake: 'Intake',
  triaged: 'Triaged',
  self_fix_guided: 'Guided',
  awaiting_approval: 'Review',
  escalated: 'Dispatched',
  reassigned: 'Re-Assigned',
  resolved: 'Resolved',
};

const STATUS_TEXT_COLOR: Record<Incident['status'], string> = {
  intake: 'text-ink/60',
  triaged: 'text-ink/70',
  self_fix_guided: 'text-brass',
  awaiting_approval: 'text-ochre',
  escalated: 'text-terracotta',
  reassigned: 'text-ochre',
  resolved: 'text-sage',
};

const STATUS_TEXT_COLOR_DARK: Record<Incident['status'], string> = {
  intake: 'text-ivory/60',
  triaged: 'text-ivory/70',
  self_fix_guided: 'text-brass',
  awaiting_approval: 'text-ochre',
  escalated: 'text-terracotta',
  reassigned: 'text-ochre',
  resolved: 'text-sage',
};

export function Sidebar({
  activeView,
  onSelectView,
  incidents,
  properties,
  selectedIncidentId,
  onSelectIncident,
  clustersCount,
  ownerRiskCount,
  tribalMemoryCount,
  openWorkOrdersCount = 0,
}: SidebarProps) {
  const { isEngineer } = useViewMode();

  const activeCount = incidents.filter(
    (i) => i.lifecycleState !== 'Closed' && i.status !== 'resolved'
  ).length;

  const navItems: Array<{
    id: WorkspaceView;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'command', label: 'Command Center', icon: LayoutDashboard },
    { id: 'desk', label: 'Incident Intelligence', icon: MessageSquare, count: activeCount },
    { id: 'technician', label: 'Technician Workspace', icon: Wrench, count: openWorkOrdersCount },
    { id: 'graph', label: 'Knowledge Graph', icon: GitBranch },
    { id: 'predictive', label: 'Predictive Risk', icon: ShieldAlert, count: clustersCount },
    { id: 'owner', label: 'Owner Intelligence', icon: TrendingUp, count: ownerRiskCount },
    {
      id: 'ops',
      label: 'Operations & Learning',
      icon: ClipboardList,
      count: tribalMemoryCount,
    },
  ];

  const getPropertyCode = (propertyId: string) =>
    properties.find((p) => p.id === propertyId)?.code ?? propertyId;

  return (
    <aside
      className={`w-full lg:w-[264px] shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col transition-colors ${
        isEngineer
          ? 'bg-night-surface border-ivory/10 text-ivory'
          : 'bg-stone/75 border-ink/8 text-ink'
      }`}
    >
      <div
        className={`px-5 py-4 border-b ${
          isEngineer ? 'border-ivory/10' : 'border-ink/8'
        }`}
      >
        <div className="label-sc text-xs text-brass">Berlin Operations</div>
        <div
          className={`font-display text-lg font-normal leading-tight mt-0.5 ${
            isEngineer ? 'text-ivory' : 'text-ink'
          }`}
        >
          Platform Workspace
        </div>
      </div>

      <nav className="p-3 space-y-1" aria-label="Primary Workspace Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-[14px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-brass ${
                isActive
                  ? isEngineer
                    ? 'bg-night text-ivory'
                    : 'bg-linen text-ink border border-ink/8'
                  : isEngineer
                    ? 'text-ivory/65 hover:text-ivory hover:bg-night/60'
                    : 'text-ink/65 hover:text-ink hover:bg-linen/60'
              }`}
            >
              {/* Active item marked with a fine brass bar */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-brass"
                />
              )}
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-brass' : ''}`}
                  strokeWidth={1.5}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`${
                    isEngineer ? 'font-mono text-brass' : 'text-ink/50'
                  } text-xs tabular-nums shrink-0 ml-2`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div
        className={`hidden lg:flex flex-1 flex-col min-h-0 border-t ${
          isEngineer ? 'border-ivory/10' : 'border-ink/8'
        }`}
      >
        <div className="px-5 pt-4 pb-2 flex items-center justify-between">
          <span
            className={`label-sc text-xs ${
              isEngineer ? 'text-ivory/55' : 'text-ink/55'
            }`}
          >
            Live Incidents
          </span>
          <span
            className={`${
              isEngineer ? 'font-mono text-brass' : 'text-ink/55'
            } text-xs tabular-nums`}
          >
            {incidents.length}
          </span>
        </div>

        <div
          className={`flex-1 overflow-y-auto px-3 pb-4 divide-y ${
            isEngineer ? 'divide-ivory/8' : 'divide-ink/8'
          }`}
        >
          {incidents.map((incident) => {
            const isSelected = selectedIncidentId === incident.id && activeView === 'desk';
            const statusColor = isEngineer
              ? STATUS_TEXT_COLOR_DARK[incident.status]
              : STATUS_TEXT_COLOR[incident.status];
            return (
              <button
                key={incident.id}
                type="button"
                onClick={() => {
                  onSelectIncident(incident.id);
                  onSelectView('desk');
                }}
                className={`relative w-full text-left px-3 py-3 transition-colors cursor-pointer rounded-[14px] focus-visible:outline-2 focus-visible:outline-brass ${
                  isSelected
                    ? isEngineer
                      ? 'bg-night'
                      : 'bg-linen border border-brass/35'
                    : isEngineer
                      ? 'hover:bg-night/60'
                      : 'hover:bg-linen/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`${
                      isEngineer ? 'font-mono text-ivory' : 'font-medium text-ink'
                    } tabular-nums truncate`}
                  >
                    {incident.id}
                  </span>
                  <span className={`font-medium shrink-0 ${statusColor}`}>
                    {STATUS_LABEL[incident.status]}
                  </span>
                </div>
                <p
                  className={`mt-1 text-sm font-medium truncate ${
                    isEngineer ? 'text-ivory/85' : 'text-ink/85'
                  }`}
                >
                  {incident.title}
                </p>
                <div
                  className={`mt-0.5 text-xs flex items-center gap-1.5 ${
                    isEngineer ? 'text-ivory/50' : 'text-ink/55'
                  }`}
                >
                  <span className={isEngineer ? 'font-mono' : ''}>
                    {getPropertyCode(incident.propertyId)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{incident.severity}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
