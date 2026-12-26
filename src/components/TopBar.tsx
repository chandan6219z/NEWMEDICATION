import { HeartHandshake, LogOut } from 'lucide-react';
import type { AuthUser } from '../types';

interface TopBarProps {
  user: AuthUser;
  activePath: 'dashboard' | 'resident' | 'patient';
  onNavigateHome: () => void;
  onLogout: () => void;
}

export function TopBar({ user, activePath, onNavigateHome, onLogout }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E3EAE8]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 text-[#0F766E] hover:text-[#115E59] transition-colors whitespace-nowrap shrink-0"
        >
          <span className="h-8 w-8 rounded-xl bg-[#CCFBF1] flex items-center justify-center shrink-0">
            <HeartHandshake className="h-4.5 w-4.5 text-[#0F766E]" aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight text-[#142322]">CareNest</span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          {user.role === 'caretaker' ? (
            <>
              <button
                type="button"
                onClick={onNavigateHome}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activePath === 'dashboard'
                    ? 'text-[#0F766E] border-[#0F766E]'
                    : 'text-[#526664] border-transparent hover:text-[#142322]'
                }`}
              >
                Residents
              </button>
              {activePath === 'resident' && (
                <span className="whitespace-nowrap shrink-0 py-1 border-b-2 border-[#0F766E] text-[#0F766E]">
                  Schedule
                </span>
              )}
            </>
          ) : (
            <span className="whitespace-nowrap shrink-0 py-1 border-b-2 border-[#0F766E] text-[#0F766E]">
              My Care Schedule
            </span>
          )}
        </nav>

        {/* Zone 3: Single account & logout action */}
        <div className="flex items-center gap-4 shrink-0">
          <span className="hidden sm:inline text-sm text-[#526664] whitespace-nowrap truncate max-w-[180px]">
            {user.name}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#142322] bg-[#F8FAF9] hover:bg-[#EAF1EF] border border-[#DCE5E2] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4 text-[#526664]" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
