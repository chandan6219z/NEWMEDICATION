import { useEffect, useState, type FormEvent } from 'react';
import { PackagePlus, X } from 'lucide-react';
import type { Medication } from '../types';
import { refillMedication } from '../lib/api';
import { formatQuantity } from '../utils/medicationLogic';

interface RefillModalProps {
  medication: Medication | null;
  onClose: () => void;
  onRefilled: (updated: Medication, addedQty: number) => void;
}

const QUICK_AMOUNTS = [10, 15, 30, 60];

export function RefillModal({ medication, onClose, onRefilled }: RefillModalProps) {
  const [amount, setAmount] = useState('30');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (medication) {
      setAmount(medication.unitType.toLowerCase() === 'ml' ? '100' : '30');
      setError(null);
    }
  }, [medication]);

  useEffect(() => {
    if (!medication) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [medication, submitting, onClose]);

  if (!medication) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Please enter a refill quantity greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      const { medication: updated } = await refillMedication(medication.id, num);
      onRefilled(updated, num);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update stock.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewTotal =
    Number.isFinite(Number(amount)) && Number(amount) > 0
      ? medication.availableQuantity + Number(amount)
      : medication.availableQuantity;

  const quickPresets =
    medication.unitType.toLowerCase() === 'ml' ? [50, 100, 150, 200] : QUICK_AMOUNTS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142322]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="refill-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#E3EAE8] shadow-xl w-full max-w-md p-6 animate-slide-up">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-[#CCFBF1] flex items-center justify-center shrink-0">
              <PackagePlus className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
            </span>
            <div>
              <h2 id="refill-modal-title" className="text-lg font-semibold text-[#142322]">
                Refill stock
              </h2>
              <p className="text-sm text-[#526664]">{medication.medicineName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close refill modal"
            className="p-1.5 rounded-lg text-[#526664] hover:bg-[#F1F5F4] transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between text-sm py-3 border-y border-[#E3EAE8]">
            <span className="text-[#526664]">Current stock</span>
            <span className="font-semibold text-[#142322] tabular-nums">
              {formatQuantity(medication.availableQuantity)} {medication.unitType.toLowerCase()}
            </span>
          </div>

          <div>
            <label htmlFor="refill-amount" className="block text-sm font-medium text-[#142322] mb-1.5">
              Quantity to add ({medication.unitType.toLowerCase()})
            </label>
            <input
              id="refill-amount"
              type="number"
              step="any"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-base font-medium text-[#142322] tabular-nums focus:border-[#0F766E] focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              {quickPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors tabular-nums ${
                    Number(amount) === preset
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#F1F5F4] text-[#526664] hover:bg-[#E3EAE8] hover:text-[#142322]'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-[#526664]">
            Updated total:{' '}
            <span className="font-semibold text-[#0F766E] tabular-nums">
              {formatQuantity(previewTotal)} {medication.unitType.toLowerCase()}
            </span>
          </p>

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
              {submitting ? 'Updating...' : 'Add to Stock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
