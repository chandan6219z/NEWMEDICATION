import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { FrequencyType, Medication, UnitType } from '../types';
import { createMedication, updateMedication } from '../lib/api';
import {
  formatServingLabel,
  normalizeTimeTo24h,
  validateMedicationForm,
  type MedicationFormErrors,
} from '../utils/medicationLogic';

const UNIT_OPTIONS: UnitType[] = ['Tablets', 'Capsules', 'Drops', 'ml'];
const FREQUENCY_OPTIONS: FrequencyType[] = [
  'Daily',
  'Morning',
  'Afternoon',
  'Evening',
  'Morning & Night',
  'As Needed',
];

interface MedicationModalProps {
  open: boolean;
  residentId: number;
  editing: Medication | null;
  onClose: () => void;
  onSaved: (medication: Medication, isEdit: boolean) => void;
}

export function MedicationModal({
  open,
  residentId,
  editing,
  onClose,
  onSaved,
}: MedicationModalProps) {
  const [medicineName, setMedicineName] = useState('');
  const [scheduledTime, setScheduledTime] = useState('08:00');
  const [unitsPerServing, setUnitsPerServing] = useState('1');
  const [availableQuantity, setAvailableQuantity] = useState('30');
  const [unitType, setUnitType] = useState<UnitType>('Tablets');
  const [frequency, setFrequency] = useState<FrequencyType>('Daily');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<MedicationFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setMedicineName(editing.medicineName);
      setScheduledTime(normalizeTimeTo24h(editing.scheduledTime));
      setUnitsPerServing(String(editing.unitsPerServing));
      setAvailableQuantity(String(editing.availableQuantity));
      setUnitType((UNIT_OPTIONS.includes(editing.unitType as UnitType) ? editing.unitType : 'Tablets') as UnitType);
      setFrequency(
        (FREQUENCY_OPTIONS.includes(editing.frequency as FrequencyType)
          ? editing.frequency
          : 'Daily') as FrequencyType,
      );
      setNotes(editing.notes ?? '');
    } else {
      setMedicineName('');
      setScheduledTime('08:00');
      setUnitsPerServing('1');
      setAvailableQuantity('30');
      setUnitType('Tablets');
      setFrequency('Daily');
      setNotes('');
    }
    setErrors({});
    setServerError(null);
  }, [open, editing]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const nextErrors = validateMedicationForm({
      medicineName,
      scheduledTime,
      unitsPerServing,
      availableQuantity,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const units = Number(unitsPerServing);
    const stock = Number(availableQuantity);
    const payload = {
      medicineName: medicineName.trim(),
      scheduledTime: normalizeTimeTo24h(scheduledTime),
      unitsPerServing: units,
      dosagePerServing: formatServingLabel(units, unitType),
      availableQuantity: stock,
      unitType,
      frequency,
      notes: notes.trim() || undefined,
    };

    setSubmitting(true);
    try {
      if (editing) {
        const { medication } = await updateMedication(editing.id, payload);
        onSaved(medication, true);
      } else {
        const { medication } = await createMedication(residentId, payload);
        onSaved(medication, false);
      }
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not save medication.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142322]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="medication-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#E3EAE8] shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 sm:p-7 animate-slide-up">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="medication-modal-title" className="text-xl font-semibold text-[#142322]">
              {editing ? 'Edit medicine' : 'Add medicine'}
            </h2>
            <p className="mt-1 text-sm text-[#526664]">
              {editing
                ? 'Update dosage, schedule time, or current stock count.'
                : 'Schedule a medicine and set the starting stock on hand.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close medicine modal"
            className="p-1.5 rounded-lg text-[#526664] hover:bg-[#F1F5F4] transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {serverError && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              {serverError}
            </div>
          )}

          <div>
            <label htmlFor="med-name" className="block text-sm font-medium text-[#142322] mb-1.5">
              Medicine Name
            </label>
            <input
              id="med-name"
              type="text"
              value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)}
              placeholder="e.g. Lisinopril 10mg"
              className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none"
            />
            {errors.medicineName && (
              <p className="mt-1 text-xs text-red-600">{errors.medicineName}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-time" className="block text-sm font-medium text-[#142322] mb-1.5">
                Scheduled Time
              </label>
              <input
                id="med-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] tabular-nums focus:border-[#0F766E] focus:outline-none"
              />
              {errors.scheduledTime && (
                <p className="mt-1 text-xs text-red-600">{errors.scheduledTime}</p>
              )}
            </div>
            <div>
              <label htmlFor="med-freq" className="block text-sm font-medium text-[#142322] mb-1.5">
                Frequency
              </label>
              <select
                id="med-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as FrequencyType)}
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none"
              >
                {FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="med-serving" className="block text-sm font-medium text-[#142322] mb-1.5">
                Qty per Serving
              </label>
              <input
                id="med-serving"
                type="number"
                step="any"
                min="0.5"
                value={unitsPerServing}
                onChange={(e) => setUnitsPerServing(e.target.value)}
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] tabular-nums focus:border-[#0F766E] focus:outline-none"
              />
              {errors.unitsPerServing && (
                <p className="mt-1 text-xs text-red-600">{errors.unitsPerServing}</p>
              )}
            </div>
            <div>
              <label htmlFor="med-stock" className="block text-sm font-medium text-[#142322] mb-1.5">
                Available Stock
              </label>
              <input
                id="med-stock"
                type="number"
                step="any"
                min="0"
                value={availableQuantity}
                onChange={(e) => setAvailableQuantity(e.target.value)}
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] tabular-nums focus:border-[#0F766E] focus:outline-none"
              />
              {errors.availableQuantity && (
                <p className="mt-1 text-xs text-red-600">{errors.availableQuantity}</p>
              )}
            </div>
            <div>
              <label htmlFor="med-unit" className="block text-sm font-medium text-[#142322] mb-1.5">
                Unit Type
              </label>
              <select
                id="med-unit"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as UnitType)}
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none"
              >
                {UNIT_OPTIONS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="med-notes" className="block text-sm font-medium text-[#142322] mb-1.5">
              Care Notes (optional)
            </label>
            <textarea
              id="med-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Give after meals with a full glass of water."
              className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-sm font-medium text-[#142322] bg-[#F8FAF9] hover:bg-[#EAF1EF] border border-[#DCE5E2] rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-xl transition-colors"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Add Medicine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
