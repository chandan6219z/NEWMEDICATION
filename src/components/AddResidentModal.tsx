import { useEffect, useState, type FormEvent } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { createResident } from '../lib/api';
import { validateResidentForm, type ResidentFormErrors } from '../utils/medicationLogic';

interface AddResidentModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (info: { id: number; fullName: string; patientLoginCode: string; pin: string }) => void;
}

export function AddResidentModal({ open, onClose, onCreated }: AddResidentModalProps) {
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [allergiesNotes, setAllergiesNotes] = useState('');
  const [patientPin, setPatientPin] = useState('2026');
  const [errors, setErrors] = useState<ResidentFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [createdResult, setCreatedResult] = useState<{
    id: number;
    fullName: string;
    patientLoginCode: string;
    pin: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setFullName('');
      setAge('');
      setRoomNumber('');
      setEmergencyContact('');
      setAllergiesNotes('');
      setPatientPin('');
      setErrors({});
      setServerError(null);
      setCreatedResult(null);
    }
  }, [open]);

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
    const nextErrors = validateResidentForm({
      fullName,
      age,
      roomNumber,
      emergencyContact,
      patientPin,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { resident } = await createResident({
        fullName: fullName.trim(),
        age: Number(age),
        roomNumber: roomNumber.trim(),
        emergencyContact: emergencyContact.trim(),
        allergiesNotes: allergiesNotes.trim(),
        patientPin: patientPin.trim(),
      });
      const info = {
        id: resident.id,
        fullName: resident.fullName,
        patientLoginCode: resident.patientLoginCode,
        pin: patientPin.trim(),
      };
      setCreatedResult(info);
      onCreated(info);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not add resident.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142322]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-resident-title"
    >
      <div className="bg-white rounded-2xl border border-[#E3EAE8] shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 sm:p-7 animate-slide-up">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-resident-title" className="text-xl font-semibold text-[#142322]">
              {createdResult ? 'Resident added' : 'Add new resident'}
            </h2>
            <p className="mt-1 text-sm text-[#526664]">
              {createdResult
                ? 'Share this sign-in ID and PIN with the resident or family.'
                : 'Create a profile and resident portal login PIN.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add resident modal"
            className="p-1.5 rounded-lg text-[#526664] hover:bg-[#F1F5F4] transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {createdResult ? (
          <div className="mt-6">
            <div className="rounded-2xl bg-[#F0FDFA] p-5 flex items-start gap-3.5">
              <CheckCircle2 className="h-6 w-6 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-2 text-sm">
                <p className="font-semibold text-[#142322]">{createdResult.fullName}</p>
                <div className="text-[#526664] space-y-1">
                  <p>
                    Patient ID:{' '}
                    <span className="font-mono font-semibold text-[#0F766E]">
                      {createdResult.patientLoginCode}
                    </span>
                  </p>
                  <p>
                    Login PIN:{' '}
                    <span className="font-mono font-semibold text-[#0F766E]">
                      {createdResult.pin}
                    </span>
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-xl transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {serverError && (
              <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                {serverError}
              </div>
            )}

            <div>
              <label htmlFor="res-name" className="block text-sm font-medium text-[#142322] mb-1.5">
                Full Name
              </label>
              <input
                id="res-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Mrs. Clara Bennett"
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none"
              />
              {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="res-age" className="block text-sm font-medium text-[#142322] mb-1.5">
                  Age
                </label>
                <input
                  id="res-age"
                  type="number"
                  min={18}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="79"
                  className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
                {errors.age && <p className="mt-1 text-xs text-red-600">{errors.age}</p>}
              </div>
              <div>
                <label htmlFor="res-room" className="block text-sm font-medium text-[#142322] mb-1.5">
                  Room Number
                </label>
                <input
                  id="res-room"
                  type="text"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="204"
                  className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none"
                />
                {errors.roomNumber && <p className="mt-1 text-xs text-red-600">{errors.roomNumber}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="res-contact" className="block text-sm font-medium text-[#142322] mb-1.5">
                Emergency Contact
              </label>
              <input
                id="res-contact"
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="e.g. Mark Bennett · (555) 391-4420"
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none"
              />
              {errors.emergencyContact && (
                <p className="mt-1 text-xs text-red-600">{errors.emergencyContact}</p>
              )}
            </div>

            <div>
              <label htmlFor="res-notes" className="block text-sm font-medium text-[#142322] mb-1.5">
                Allergies & Medical Notes
              </label>
              <textarea
                id="res-notes"
                rows={2}
                value={allergiesNotes}
                onChange={(e) => setAllergiesNotes(e.target.value)}
                placeholder="e.g. Allergic to Penicillin. Prefers water with morning doses."
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] focus:border-[#0F766E] focus:outline-none resize-none"
              />
            </div>

            <div>
              <label htmlFor="res-pin" className="block text-sm font-medium text-[#142322] mb-1.5">
                Patient Login PIN
              </label>
              <input
                id="res-pin"
                type="text"
                inputMode="numeric"
                value={patientPin}
                onChange={(e) => setPatientPin(e.target.value)}
                placeholder="4 to 12 characters (e.g. 4821)"
                className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm font-mono text-[#142322] focus:border-[#0F766E] focus:outline-none"
              />
              <p className="mt-1 text-xs text-[#6B807D]">
                A unique Patient ID is generated automatically from the room number.
              </p>
              {errors.patientPin && <p className="mt-1 text-xs text-red-600">{errors.patientPin}</p>}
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
                {submitting ? 'Saving...' : 'Save Resident'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
