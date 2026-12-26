import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import type { AuthUser, CaretakerDashboardData } from '../types';
import { fetchCaretakerDashboard } from '../lib/api';
import { formatReadableDate, formatTodayDate, getGreeting } from '../utils/medicationLogic';
import { Avatar } from './Avatar';
import { AddResidentModal } from './AddResidentModal';

interface CaretakerDashboardProps {
  user: AuthUser;
  onSelectResident: (residentId: number) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

type ResidentFilter = 'all' | 'pending' | 'alerts';

export function CaretakerDashboard({
  user,
  onSelectResident,
  onNotify,
}: CaretakerDashboardProps) {
  const [data, setData] = useState<CaretakerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ResidentFilter>('all');
  const [addOpen, setAddOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const result = await fetchCaretakerDashboard();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load residents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredResidents = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    return data.residents.filter((r) => {
      if (filter === 'pending' && r.dosesPendingToday === 0) return false;
      if (filter === 'alerts' && r.lowStockCount === 0 && r.outOfStockCount === 0) return false;
      if (!query) return true;
      return (
        r.fullName.toLowerCase().includes(query) ||
        r.roomNumber.toLowerCase().includes(query) ||
        r.patientLoginCode.toLowerCase().includes(query)
      );
    });
  }, [data, search, filter]);

  const todayFormatted = formatReadableDate(formatTodayDate());
  const firstName = user.name.split(/\s+/)[0] || user.name;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 animate-fade-in">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-[#526664]">{todayFormatted}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#142322]">
            {getGreeting()}, {firstName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors shadow-sm whitespace-nowrap shrink-0"
        >
          <Plus className="h-4.5 w-4.5" aria-hidden="true" />
          <span>Add Resident</span>
        </button>
      </div>

      {/* Summary metric strip (3 crisp cards) */}
      <section aria-label="Today's summary" className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#E3EAE8] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#526664]">Total Residents</span>
            <Users className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-[#142322] tabular-nums">
            {loading ? '—' : data?.summary.totalResidents ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#6B807D]">Under your daily care</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E3EAE8] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#526664]">Doses Pending Today</span>
            <Clock className="h-5 w-5 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-[#142322] tabular-nums">
            {loading ? '—' : data?.summary.dosesPendingToday ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#6B807D] tabular-nums">
            {loading ? 'Loading schedule...' : `${data?.summary.dosesTakenToday ?? 0} doses already confirmed`}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E3EAE8] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#526664]">Low / Out-of-Stock Alerts</span>
            <AlertTriangle
              className={`h-5 w-5 ${
                (data?.summary.outOfStockCount ?? 0) > 0
                  ? 'text-red-600'
                  : (data?.summary.stockAlerts ?? 0) > 0
                    ? 'text-amber-600'
                    : 'text-emerald-600'
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 text-3xl font-semibold text-[#142322] tabular-nums">
            {loading ? '—' : data?.summary.stockAlerts ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#6B807D] tabular-nums">
            {loading
              ? 'Checking inventory...'
              : (data?.summary.stockAlerts ?? 0) === 0
                ? 'All medicines stocked above 5 servings'
                : `${data?.summary.outOfStockCount ?? 0} out of stock · ${data?.summary.lowStockCount ?? 0} running low`}
          </p>
        </div>
      </section>

      {/* Search and filter toolbar */}
      <section className="mt-9 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="h-4 w-4 text-[#6B807D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search residents"
            placeholder="Search by name or room..."
            className="w-full rounded-xl border border-[#DCE5E2] bg-white pl-10 pr-4 py-2.5 text-sm text-[#142322] placeholder:text-[#849996] focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Filter residents"
          className="flex items-center gap-1 p-1 bg-[#EDF2F0] rounded-xl self-start sm:self-auto"
        >
          {(
            [
              { id: 'all', label: 'All Residents' },
              { id: 'pending', label: 'Pending Doses' },
              { id: 'alerts', label: 'Stock Alerts' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#0F766E] shadow-sm'
                  : 'text-[#526664] hover:text-[#142322]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="mt-6 rounded-2xl bg-red-50 border border-red-200 px-5 py-4 text-sm text-red-700 flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading skeletons */}
      {loading && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-[#E3EAE8] p-6 h-44 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty states */}
      {!loading && !error && data && data.residents.length === 0 && (
        <div className="mt-8 bg-white rounded-2xl border border-[#E3EAE8] p-12 text-center">
          <div className="h-12 w-12 rounded-2xl bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center mx-auto">
            <Users className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[#142322]">No residents added yet</h2>
          <p className="mt-1.5 text-sm text-[#526664] max-w-sm mx-auto">
            Add your first resident to start tracking daily schedules, doses given, and medicine
            stock alerts.
          </p>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add First Resident</span>
          </button>
        </div>
      )}

      {!loading && !error && data && data.residents.length > 0 && filteredResidents.length === 0 && (
        <div className="mt-8 bg-white rounded-2xl border border-[#E3EAE8] p-10 text-center">
          <p className="text-base font-medium text-[#142322]">No matching residents</p>
          <p className="mt-1 text-sm text-[#526664]">
            Try clearing your search or switching the filter tab.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className="mt-4 text-sm font-semibold text-[#0F766E] hover:text-[#115E59]"
          >
            Reset filters
          </button>
        </div>
      )}

      {/* Residents Grid */}
      {!loading && !error && filteredResidents.length > 0 && (
        <section
          aria-label="Residents list"
          className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {filteredResidents.map((resident) => {
            const totalMeds = resident.totalMedicines;
            const progressPct =
              totalMeds > 0 ? Math.round((resident.dosesTakenToday / totalMeds) * 100) : 0;
            const allDone = totalMeds > 0 && resident.dosesPendingToday === 0;
            const hasOut = resident.outOfStockCount > 0;
            const hasLow = resident.lowStockCount > 0;

            return (
              <button
                key={resident.id}
                type="button"
                onClick={() => onSelectResident(resident.id)}
                className="group w-full h-full flex flex-col justify-between text-left bg-white hover:bg-[#FCFDFC] rounded-2xl border border-[#E3EAE8] hover:border-[#BFD4CF] p-6 transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              >
                <div className="w-full">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <Avatar name={resident.fullName} src={resident.avatarUrl} size="lg" />
                      <div className="min-w-0">
                        <h2 className="text-lg font-semibold text-[#142322] truncate group-hover:text-[#0F766E] transition-colors">
                          {resident.fullName}
                        </h2>
                        <p className="mt-0.5 text-sm text-[#526664] tabular-nums">
                          Room {resident.roomNumber} · Age {resident.age} · ID{' '}
                          <span className="font-mono text-[#142322]">
                            {resident.patientLoginCode}
                          </span>
                        </p>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-5 w-5 text-[#849996] group-hover:text-[#0F766E] group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
                      aria-hidden="true"
                    />
                  </div>

                  {/* Progress bar */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#526664] tabular-nums">
                        {totalMeds === 0
                          ? 'No medicines scheduled yet'
                          : `${resident.dosesTakenToday} of ${totalMeds} doses taken today`}
                      </span>
                      {allDone && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          All done
                        </span>
                      )}
                    </div>
                    <div className="mt-2 h-2 w-full rounded-full bg-[#EDF2F0] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          allDone ? 'bg-emerald-500' : 'bg-[#0F766E]'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Quiet semantic status line */}
                <div className="mt-4 pt-3.5 border-t border-[#EDF2F0] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold w-full">
                  {hasOut && (
                    <span className="inline-flex items-center gap-1.5 text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {resident.outOfStockCount}{' '}
                      {resident.outOfStockCount === 1 ? 'medicine' : 'medicines'} out of stock
                    </span>
                  )}
                  {hasLow && (
                    <span className="inline-flex items-center gap-1.5 text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {resident.lowStockCount}{' '}
                      {resident.lowStockCount === 1 ? 'medicine' : 'medicines'} running low
                    </span>
                  )}
                  {!hasOut && !hasLow && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {totalMeds === 0 ? 'Ready to add schedule' : 'All medicines well stocked'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </section>
      )}

      <AddResidentModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(info) => {
          onNotify('success', `Added ${info.fullName} (ID: ${info.patientLoginCode}).`);
          loadDashboard();
        }}
      />
    </main>
  );
}
