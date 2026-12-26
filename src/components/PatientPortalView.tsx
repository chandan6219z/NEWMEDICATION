import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  Pill,
} from 'lucide-react';
import type { PatientPortalData } from '../types';
import { fetchPatientPortal } from '../lib/api';
import {
  calculateStockPercent,
  formatQuantity,
  formatReadableDate,
  formatTimeDisplay,
  formatTimestampTime,
  getGreeting,
} from '../utils/medicationLogic';
import { Avatar } from './Avatar';

export function PatientPortalView() {
  const [data, setData] = useState<PatientPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    setError(null);
    try {
      const result = await fetchPatientPortal();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your schedule.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-5">
        <div className="h-24 rounded-2xl bg-white border border-[#E3EAE8] animate-pulse" />
        <div className="h-32 rounded-2xl bg-white border border-[#E3EAE8] animate-pulse" />
        <div className="h-32 rounded-2xl bg-white border border-[#E3EAE8] animate-pulse" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-red-200 p-8 text-center">
          <p className="text-lg font-semibold text-red-700">
            {error || 'We could not find your schedule right now.'}
          </p>
          <button
            type="button"
            onClick={loadPortal}
            className="mt-5 px-6 py-3 rounded-xl bg-[#0F766E] text-white text-base font-semibold"
          >
            Try Again
          </button>
        </div>
      </main>
    );
  }

  const { resident, medications, todayDate } = data;
  const takenToday = medications.filter((m) => m.takenToday).length;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-fade-in">
      {/* Warm Senior-Friendly Greeting */}
      <section className="bg-white rounded-2xl border border-[#E3EAE8] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-6">
        <Avatar name={resident.fullName} src={resident.avatarUrl} size="xl" />
        <div>
          <p className="text-base text-[#526664]">{formatReadableDate(todayDate)}</p>
          <h1 className="mt-1 text-2xl sm:text-4xl font-semibold tracking-tight text-[#142322] [text-wrap:balance]">
            {getGreeting()}, {resident.fullName} — Room {resident.roomNumber}
          </h1>
          <p className="mt-2 text-lg text-[#526664] tabular-nums">
            {medications.length === 0
              ? 'No medicines scheduled for today.'
              : `${takenToday} of ${medications.length} medicines taken today.`}
          </p>
        </div>
      </section>

      {/* My Medicines Today */}
      <section className="mt-10">
        <h2 className="text-2xl font-semibold text-[#142322]">My Medicines Today</h2>
        <p className="mt-1 text-base text-[#526664]">
          Your caretaker confirms each dose when it is given.
        </p>

        {medications.length === 0 ? (
          <div className="mt-5 bg-white rounded-2xl border border-[#E3EAE8] p-10 text-center">
            <Pill className="h-8 w-8 text-[#0F766E] mx-auto" aria-hidden="true" />
            <p className="mt-3 text-lg text-[#526664]">No medicines are listed for you today.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {medications.map((med) => {
              const isTaken = med.takenToday;
              const isOut = med.stockStatus === 'out_of_stock';

              return (
                <article
                  key={med.id}
                  className="bg-white rounded-2xl border border-[#E3EAE8] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                >
                  <div>
                    <p className="text-lg font-semibold text-[#0F766E] font-mono tabular-nums">
                      {formatTimeDisplay(med.scheduledTime)}
                    </p>
                    <h3 className="mt-1 text-2xl font-semibold text-[#142322]">
                      {med.medicineName}
                    </h3>
                    <p className="mt-1 text-lg text-[#526664]">
                      Dose: {med.dosagePerServing} · {med.frequency}
                    </p>
                    {med.notes && (
                      <p className="mt-2 text-base text-[#6B807D]">{med.notes}</p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {isTaken ? (
                      <div className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-emerald-50 text-emerald-800 text-lg font-semibold">
                        <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>
                          Taken ✓
                          {med.takenAtToday ? (
                            <span className="block text-sm font-normal text-emerald-700 tabular-nums">
                              at {formatTimestampTime(med.takenAtToday)}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    ) : isOut ? (
                      <div className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-red-50 text-red-700 text-lg font-semibold">
                        <AlertTriangle className="h-6 w-6 text-red-600 shrink-0" aria-hidden="true" />
                        <span>Refill Needed</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-amber-50 text-amber-800 text-lg font-semibold">
                        <Clock className="h-6 w-6 text-amber-600 shrink-0" aria-hidden="true" />
                        <span>Upcoming</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* My Medicine Stock (Read-Only) */}
      {medications.length > 0 && (
        <section className="mt-12">
          <div className="flex items-center gap-2.5">
            <Package className="h-6 w-6 text-[#0F766E]" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-[#142322]">My Medicine Stock</h2>
          </div>
          <p className="mt-1 text-base text-[#526664]">
            Read-only supply count so you and your family know when a refill is coming up.
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {medications.map((med) => {
              const pct = calculateStockPercent(med.availableQuantity, med.totalInitialQuantity);
              const isOut = med.stockStatus === 'out_of_stock';
              const isLow = med.stockStatus === 'low';
              const barColor = isOut
                ? 'bg-red-500'
                : isLow
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';

              return (
                <div
                  key={`stock-${med.id}`}
                  className="bg-white rounded-2xl border border-[#E3EAE8] p-6"
                >
                  <h3 className="text-xl font-semibold text-[#142322]">{med.medicineName}</h3>
                  <p className="mt-1.5 text-lg text-[#526664] tabular-nums">
                    <span className="font-semibold text-[#142322]">
                      {formatQuantity(med.availableQuantity)}
                    </span>{' '}
                    {med.unitType.toLowerCase()} remaining
                  </p>
                  <div className="mt-3 h-2.5 w-full rounded-full bg-[#EDF2F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p
                    className={`mt-2.5 text-base font-medium ${
                      isOut
                        ? 'text-red-700'
                        : isLow
                          ? 'text-amber-800'
                          : 'text-emerald-700'
                    }`}
                  >
                    {isOut
                      ? 'Out of stock — caretaker notified for refill'
                      : isLow
                        ? `Running low (${med.servingsLeft} ${med.servingsLeft === 1 ? 'dose' : 'doses'} left)`
                        : `Good supply (${med.servingsLeft} doses left)`}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
