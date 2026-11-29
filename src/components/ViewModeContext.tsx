import { createContext, useContext, useState, type ReactNode } from 'react';

export type ViewMode = 'story' | 'product' | 'engineer';

interface ViewModeContextValue {
  mode: ViewMode;
  setMode: (mode: ViewMode) => void;
  isStory: boolean;
  isProduct: boolean;
  isEngineer: boolean;
}

const ViewModeContext = createContext<ViewModeContextValue>({
  mode: 'story',
  setMode: () => {},
  isStory: true,
  isProduct: false,
  isEngineer: false,
});

export function ViewModeProvider({
  children,
  initialMode = 'story',
}: {
  children: ReactNode;
  initialMode?: ViewMode;
}) {
  const [mode, setMode] = useState<ViewMode>(initialMode);
  return (
    <ViewModeContext.Provider
      value={{
        mode,
        setMode,
        isStory: mode === 'story',
        isProduct: mode === 'product',
        isEngineer: mode === 'engineer',
      }}
    >
      {children}
    </ViewModeContext.Provider>
  );
}

export function useViewMode(): ViewModeContextValue {
  return useContext(ViewModeContext);
}

const MODE_OPTIONS: Array<{ id: ViewMode; label: string }> = [
  { id: 'story', label: 'Story' },
  { id: 'product', label: 'Product' },
  { id: 'engineer', label: 'Engineer' },
];

export function ViewModeSwitch({
  compact = false,
  dark = false,
}: {
  compact?: boolean;
  dark?: boolean;
}) {
  const { mode, setMode } = useViewMode();

  return (
    <div
      role="tablist"
      aria-label="Perspective mode"
      className={`inline-flex items-center p-1 rounded-[16px] border whitespace-nowrap shrink-0 ${
        dark
          ? 'bg-night-surface border-ivory/12'
          : 'bg-stone border-ink/8'
      }`}
    >
      {MODE_OPTIONS.map((opt) => {
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setMode(opt.id)}
            className={`${
              compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-1.5 text-sm'
            } rounded-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? opt.id === 'engineer'
                  ? 'bg-night text-ivory border border-brass/45'
                  : dark
                    ? 'bg-ivory text-ink'
                    : 'bg-ink text-ivory'
                : dark
                  ? 'text-ivory/65 hover:text-ivory'
                  : 'text-ink/60 hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
