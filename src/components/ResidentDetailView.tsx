import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  History,
  PackagePlus,
  Pencil,
  Phone,
  Pill,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Medication, ResidentDetailData } from '../types';
import {
  confirmDose,
  deleteMedication,
  deleteResident,
  fetchResidentDetail,
} from '../lib/api';
import {
  calculateStockPercent,
  formatQuantity,
  formatReadableDate,
  formatServingLabel,
  formatTimeDisplay,
  formatTimestampTime,
} from '../utils/medicationLogic';
import { Avatar } from './Avatar';
import { MedicationModal } from './MedicationModal';
import { RefillModal } from './RefillModal';
import { ConfirmDialog } from './ConfirmDialog';

interface ResidentDetailViewProps {
  residentId: number;
  onBack: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ResidentDetailView({
  residentId,
  onBack,
  onNotify,
}: ResidentDetailViewProps) {
  const [data, setData] = useState<ResidentDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'schedule' | 'history'>('schedule');

  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [refillMed, setRefillMed] = useState<Medication | null>(null);
  const [confirmingMedId, setConfirmingMedId] = useState<number | null>(null);

  const [deletingMed, setDeletingMed] = useState<Medication | null>(null);
  const [deleteResidentOpen, setDeleteResidentOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    setError(null);
    try {
      const result = await fetchResidentDetail(residentId);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load resident profile.');
    } finally {
      setLoading(false);
    }
  }, [residentId]);

  useEffect(() => {
    setLoading(true);
    loadDetail();
  }, [loadDetail]);

  const handleConfirmDose = async (med: Medication) => {
    setConfirmingMedId(med.id);
    try {
      const { medication: updated, log } = await confirmDose(med.id);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          medications: prev.medications.map((m) => (m.id === updated.id ? updated : m)),
          doseLogs: [log, ...prev.doseLogs],
        };
      });
      onNotify(
        'success',
        `Confirmed ${med.medicineName}. Stock updated to ${formatQuantity(updated.availableQuantity)} ${updated.unitType.toLowerCase()}.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not confirm dose.');
    } finally {
      setConfirmingMedId(null);
    }
  };

  const handleDeleteMed = async () => {
    if (!deletingMed) return;
    setDeleteBusy(true);
    try {
      await deleteMedication(deletingMed.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              medications: prev.medications.filter((m) => m.id !== deletingMed.id),
              doseLogs: prev.doseLogs.filter((l) => l.medicationId !== deletingMed.id),
            }
          : prev,
      );
      onNotify('success', `Removed ${deletingMed.medicineName}.`);
      setDeletingMed(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not remove medicine.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDeleteResident = async () => {
    if (!data) return;
    setDeleteBusy(true);
    try {
      await deleteResident(data.resident.id);
      onNotify('success', `Removed ${data.resident.fullName} from your care list.`);
      setDeleteResidentOpen(false);
      onBack();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not remove resident.');
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <div className="h-6 w-32 bg-[#E3EAE8] rounded-lg animate-pulse" />
        <div className="mt-6 h-36 bg-white rounded-2xl border border-[#E3EAE8] animate-pulse" />
        <div className="mt-6 space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl border border-[#E3EAE8] animate-pulse" />
          ))}
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#526664] hover:text-[#142322]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Residents</span>
        </button>
        <div className="mt-6 bg-white rounded-2xl border border-red-200 p-8 text-center">
          <p className="text-base font-semibold text-red-700">
            {error || 'Resident profile not found.'}
          </p>
          <button
            type="button"
            onClick={loadDetail}
            className="mt-4 px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
          >
            Try Again
          </button>
        </div>
      </main>
    );
  }

  const { resident, medications, doseLogs } = data;
  const takenCount = medications.filter((m) => m.takenToday).length;

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 animate-fade-in">
      {/* Back button */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#526664] hover:text-[#0F766E] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Residents</span>
      </button>

      {/* Resident Profile Header Card */}
      <section className="mt-5 bg-white rounded-2xl border border-[#E3EAE8] p-6 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4 sm:gap-5 min-w-0">
            <Avatar name={resident.fullName} src={resident.avatarUrl} size="xl" />
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#142322]">
                {resident.fullName}
              </h1>
              <p className="mt-1 text-sm text-[#526664] tabular-nums">
                Room {resident.roomNumber} · Age {resident.age} · Resident Login ID:{' '}
                <span className="font-mono font-medium text-[#0F766E]">
                  {resident.patientLoginCode}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-[#526664]">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  {resident.emergencyContact}
                </span>
              </div>
              {resident.allergiesNotes && (
                <p className="mt-3 text-sm text-[#142322] bg-[#F8FAF9] rounded-xl px-3.5 py-2.5 inline-block max-w-2xl">
                  <span className="font-semibold text-[#0F766E]">Notes & Allergies: </span>
                  {resident.allergiesNotes}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start">
            <button
              type="button"
              onClick={() => {
                setEditingMed(null);
                setMedModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Medicine</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteResidentOpen(true)}
              aria-label={`Remove ${resident.fullName}`}
              className="p-2.5 rounded-xl border border-[#DCE5E2] bg-white hover:bg-red-50 hover:border-red-200 text-[#526664] hover:text-red-600 transition-colors"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Tabs: Today's Schedule vs Recent History */}
      <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Resident sections"
          className="inline-flex items-center gap-1 p-1 bg-[#EDF2F0] rounded-xl self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedule'}
            onClick={() => setActiveTab('schedule')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'schedule'
                ? 'bg-white text-[#0F766E] shadow-sm'
                : 'text-[#526664] hover:text-[#142322]'
            }`}
          >
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>Today&apos;s Schedule</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-white text-[#0F766E] shadow-sm'
                : 'text-[#526664] hover:text-[#142322]'
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span>Recent History</span>
          </button>
        </div>

        {activeTab === 'schedule' && medications.length > 0 && (
          <p className="text-sm text-[#526664] tabular-nums">
            <span className="font-semibold text-[#142322]">{takenCount}</span> of{' '}
            <span className="font-semibold text-[#142322]">{medications.length}</span> doses
            confirmed today
          </p>
        )}
      </div>

      {/* Tab Panel: Today's Medication Schedule */}
      {activeTab === 'schedule' && (
        <section className="mt-5">
          {medications.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E3EAE8] p-12 text-center">
              <div className="h-12 w-12 rounded-2xl bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center mx-auto">
                <Pill className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#142322]">
                No medicines added for this resident yet
              </h2>
              <p className="mt-1.5 text-sm text-[#526664] max-w-sm mx-auto">
                Add scheduled prescriptions with dosage and starting stock so doses can be logged
                each day.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingMed(null);
                  setMedModalOpen(true);
                }}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add First Medicine</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {medications.map((med) => {
                const stockPct = calculateStockPercent(
                  med.availableQuantity,
                  med.totalInitialQuantity,
                );
                const isOut = med.stockStatus === 'out_of_stock';
                const isLow = med.stockStatus === 'low';
                const barColor = isOut
                  ? 'bg-red-500'
                  : isLow
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
                const busy = confirmingMedId === med.id;

                return (
                  <article
                    key={med.id}
                    className="bg-white rounded-2xl border border-[#E3EAE8] p-5 sm:p-6 transition-all"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      {/* Time + Medicine Details */}
                      <div className="flex flex-col sm:flex-row sm:items-start gap-4 min-w-0 flex-1">
                        <div className="sm:w-24 shrink-0">
                          <p className="text-base font-semibold text-[#0F766E] tabular-nums font-mono">
                            {formatTimeDisplay(med.scheduledTime)}
                          </p>
                          <p className="text-xs text-[#6B807D]">{med.frequency}</p>
                        </div>

                        <div className="min-w-0 flex-1">
                          <h2 className="text-lg font-semibold text-[#142322]">
                            {med.medicineName}
                          </h2>
                          <p className="mt-0.5 text-sm text-[#526664]">
                            Serving: {med.dosagePerServing} · {med.unitType}
                          </p>
                          {med.notes && (
                            <p className="mt-1.5 text-sm text-[#6B807D]">{med.notes}</p>
                          )}

                          {/* Stock progress bar & counter */}
                          <div className="mt-4 max-w-md">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[#142322] tabular-nums">
                                Available: {formatQuantity(med.availableQuantity)} /{' '}
                                {formatQuantity(med.totalInitialQuantity)}{' '}
                                {med.unitType.toLowerCase()}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  isOut
                                    ? 'text-red-700'
                                    : isLow
                                      ? 'text-amber-700'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {isOut ? (
                                  <>
                                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                    Out of Stock — Refill Needed
                                  </>
                                ) : isLow ? (
                                  <>
                                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                    Low Stock · {med.servingsLeft}{' '}
                                    {med.servingsLeft === 1 ? 'serving' : 'servings'} left
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    In Stock · {med.servingsLeft} servings left
                                  </>
                                )}
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 w-full rounded-full bg-[#EDF2F0] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                style={{ width: `${stockPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Interactive Actions */}
                      <div className="flex flex-wrap items-center gap-2.5 lg:flex-col lg:items-end shrink-0">
                        {med.takenToday ? (
                          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-sm font-semibold">
                            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" aria-hidden="true" />
                            <span className="tabular-nums">
                              Taken{' '}
                              {med.takenAtToday ? `at ${formatTimestampTime(med.takenAtToday)}` : ''}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isOut || busy}
                            onClick={() => handleConfirmDose(med)}
                            aria-label={`Confirm given ${med.medicineName}`}
                            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                              isOut
                                ? 'bg-[#F1F5F4] text-[#849996] cursor-not-allowed'
                                : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                            }`}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {busy
                                ? 'Confirming...'
                                : isOut
                                  ? 'Refill to Confirm'
                                  : 'Confirm Given'}
                            </span>
                          </button>
                        )}

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRefillMed(med)}
                            aria-label={`Refill stock for ${med.medicineName}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Refill (+)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMed(med);
                              setMedModalOpen(true);
                            }}
                            aria-label={`Edit ${med.medicineName}`}
                            className="p-2 rounded-xl text-[#526664] hover:text-[#0F766E] hover:bg-[#F1F5F4] transition-colors"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingMed(med)}
                            aria-label={`Delete ${med.medicineName}`}
                            className="p-2 rounded-xl text-[#526664] hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab Panel: Recent History */}
      {activeTab === 'history' && (
        <section className="mt-5 bg-white rounded-2xl border border-[#E3EAE8] overflow-hidden">
          {doseLogs.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-base font-medium text-[#142322]">No dose history recorded yet</p>
              <p className="mt-1 text-sm text-[#526664]">
                Confirmed doses will appear here automatically with dates and timestamps.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3EAE8] bg-[#F8FAF9] text-xs font-semibold text-[#526664]">
                    <th className="py-3.5 px-5">Date</th>
                    <th className="py-3.5 px-5">Medicine</th>
                    <th className="py-3.5 px-5">Scheduled</th>
                    <th className="py-3.5 px-5">Confirmed At</th>
                    <th className="py-3.5 px-5 text-right">Deducted</th>
                    <th className="py-3.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F0] text-sm">
                  {doseLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FCFDFC] transition-colors">
                      <td className="py-3.5 px-5 text-[#142322] whitespace-nowrap tabular-nums">
                        {formatReadableDate(log.date)}
                      </td>
                      <td className="py-3.5 px-5 font-medium text-[#142322]">
                        {log.medicineName || `Medicine #${log.medicationId}`}
                      </td>
                      <td className="py-3.5 px-5 text-[#526664] font-mono text-xs tabular-nums whitespace-nowrap">
                        {formatTimeDisplay(log.scheduledTime)}
                      </td>
                      <td className="py-3.5 px-5 text-[#526664] tabular-nums whitespace-nowrap">
                        {formatTimestampTime(log.confirmedAt)}
                      </td>
                      <td className="py-3.5 px-5 text-right text-[#526664] tabular-nums whitespace-nowrap">
                        {formatServingLabel(log.quantityDeducted, log.unitType || '')}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <MedicationModal
        open={medModalOpen}
        residentId={resident.id}
        editing={editingMed}
        onClose={() => {
          setMedModalOpen(false);
          setEditingMed(null);
        }}
        onSaved={(med, isEdit) => {
          onNotify(
            'success',
            isEdit ? `Updated ${med.medicineName}.` : `Added ${med.medicineName} to schedule.`,
          );
          loadDetail();
        }}
      />

      <RefillModal
        medication={refillMed}
        onClose={() => setRefillMed(null)}
        onRefilled={(updated, addedQty) => {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  medications: prev.medications.map((m) => (m.id === updated.id ? updated : m)),
                }
              : prev,
          );
          onNotify(
            'success',
            `Refilled ${updated.medicineName} (+${formatQuantity(addedQty)} ${updated.unitType.toLowerCase()}).`,
          );
        }}
      />

      <ConfirmDialog
        open={deletingMed !== null}
        title="Remove medicine?"
        description={
          deletingMed
            ? `This will remove ${deletingMed.medicineName} and its dose history for ${resident.fullName}.`
            : ''
        }
        confirmLabel="Remove Medicine"
        busy={deleteBusy}
        onConfirm={handleDeleteMed}
        onCancel={() => setDeletingMed(null)}
      />

      <ConfirmDialog
        open={deleteResidentOpen}
        title="Remove resident?"
        description={`This will permanently remove ${resident.fullName}, their medications, and dose history.`}
        confirmLabel="Remove Resident"
        busy={deleteBusy}
        onConfirm={handleDeleteResident}
        onCancel={() => setDeleteResidentOpen(false)}
      />
    </main>
  );
}
