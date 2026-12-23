import type { ViewTab } from '../types';

interface TopBarProps {
  activeTab: ViewTab;
  role: 'candidate' | 'assessor';
  onSelectTab: (tab: ViewTab) => void;
  onSubmitReport: () => void;
}

export function TopBar({ activeTab, role, onSelectTab, onSubmitReport }: TopBarProps) {
  const navItems: { id: ViewTab; label: string }[] =
    role === 'assessor'
      ? [
          { id: 'sandbox', label: 'Sandbox' },
          { id: 'bugs', label: 'Bug Log' },
          { id: 'reports', label: 'Reports' },
        ]
      : [
          { id: 'sandbox', label: 'Sandbox' },
          { id: 'bugs', label: 'Bug Log' },
        ];

  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-sm border-b border-slate-200/90 no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('sandbox')}
          className="text-[19px] font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
        >
          BugLab
        </button>

        <nav
          aria-label="Primary"
          className="flex items-center gap-6 sm:gap-7 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-slate-950'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F766E] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          data-test="header-submit-report"
          onClick={onSubmitReport}
          className="px-4 py-2 text-[13px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Submit Report
        </button>
      </div>
    </header>
  );
}
