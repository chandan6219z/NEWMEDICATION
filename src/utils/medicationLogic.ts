import type { StockStatus } from '../types.ts';

export const LOW_STOCK_SERVINGS_THRESHOLD = 5;

export function calculateServingsLeft(availableQuantity: number, unitsPerServing: number): number {
  if (!Number.isFinite(availableQuantity) || availableQuantity <= 0) {
    return 0;
  }
  if (!Number.isFinite(unitsPerServing) || unitsPerServing <= 0) {
    return 0;
  }
  return Math.floor(availableQuantity / unitsPerServing);
}

export function getStockStatus(availableQuantity: number, unitsPerServing: number): StockStatus {
  const servings = calculateServingsLeft(availableQuantity, unitsPerServing);
  if (servings <= 0 || availableQuantity <= 0) {
    return 'out_of_stock';
  }
  if (servings <= LOW_STOCK_SERVINGS_THRESHOLD) {
    return 'low';
  }
  return 'healthy';
}

export function calculateStockPercent(availableQuantity: number, totalInitialQuantity: number): number {
  if (!Number.isFinite(totalInitialQuantity) || totalInitialQuantity <= 0) {
    return 0;
  }
  const pct = (Math.max(0, availableQuantity) / totalInitialQuantity) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function normalizeTimeTo24h(input: string): string {
  const trimmed = input.trim().toUpperCase();
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (match24) {
    const h = Math.min(23, Math.max(0, Number(match24[1])));
    const m = Math.min(59, Math.max(0, Number(match24[2])));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/.exec(trimmed);
  if (match12) {
    let h = Number(match12[1]);
    const m = Math.min(59, Math.max(0, Number(match12[2])));
    const period = match12[3];
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return '08:00';
}

export function formatTimeDisplay(timeStr: string): string {
  const normalized = normalizeTimeTo24h(timeStr);
  const [hStr, mStr] = normalized.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function compareScheduledTimes(a: string, b: string): number {
  const ta = normalizeTimeTo24h(a);
  const tb = normalizeTimeTo24h(b);
  return ta.localeCompare(tb);
}

export function getGreeting(hour: number = new Date().getHours()): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function formatTodayDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(isoOrYmd: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd);
  const date = dateOnly ? new Date(`${isoOrYmd}T12:00:00`) : new Date(isoOrYmd);
  if (Number.isNaN(date.getTime())) return isoOrYmd;
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimestampTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function getInitials(fullName: string): string {
  const cleaned = fullName.replace(/^(Mr\.|Mrs\.|Ms\.|Dr\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatServingLabel(unitsPerServing: number, unitType: string): string {
  const qty = formatQuantity(unitsPerServing);
  const lower = unitType.toLowerCase();
  if (lower === 'ml' || lower === 'drops') {
    return `${qty} ${lower === 'ml' ? 'ml' : unitsPerServing === 1 ? 'drop' : 'drops'}`;
  }
  const singular = lower.endsWith('s') ? lower.slice(0, -1) : lower;
  return `${qty} ${unitsPerServing === 1 ? singular : lower}`;
}

export interface ResidentFormErrors {
  fullName?: string;
  age?: string;
  roomNumber?: string;
  emergencyContact?: string;
  patientPin?: string;
}

export function validateResidentForm(input: {
  fullName: string;
  age: string;
  roomNumber: string;
  emergencyContact: string;
  patientPin: string;
}): ResidentFormErrors {
  const errors: ResidentFormErrors = {};
  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Please enter the resident’s full name.';
  }
  const ageNum = Number(input.age);
  if (!input.age.trim() || !Number.isInteger(ageNum) || ageNum < 18 || ageNum > 120) {
    errors.age = 'Age must be a whole number between 18 and 120.';
  }
  if (!input.roomNumber.trim()) {
    errors.roomNumber = 'Room number is required.';
  }
  if (input.emergencyContact.trim().length < 3) {
    errors.emergencyContact = 'Emergency contact is required.';
  }
  if (input.patientPin.trim().length < 4 || input.patientPin.trim().length > 12) {
    errors.patientPin = 'Patient PIN must be 4 to 12 characters.';
  }
  return errors;
}

export interface MedicationFormErrors {
  medicineName?: string;
  scheduledTime?: string;
  unitsPerServing?: string;
  availableQuantity?: string;
}

export function validateMedicationForm(input: {
  medicineName: string;
  scheduledTime: string;
  unitsPerServing: string;
  availableQuantity: string;
}): MedicationFormErrors {
  const errors: MedicationFormErrors = {};
  if (input.medicineName.trim().length < 2) {
    errors.medicineName = 'Medicine name is required.';
  }
  if (!/^\d{2}:\d{2}$/.test(normalizeTimeTo24h(input.scheduledTime))) {
    errors.scheduledTime = 'Please select a valid scheduled time.';
  }
  const units = Number(input.unitsPerServing);
  if (!input.unitsPerServing.trim() || !Number.isFinite(units) || units <= 0) {
    errors.unitsPerServing = 'Serving quantity must be greater than 0.';
  }
  const stock = Number(input.availableQuantity);
  if (!input.availableQuantity.trim() || !Number.isFinite(stock) || stock < 0) {
    errors.availableQuantity = 'Stock quantity cannot be negative.';
  }
  return errors;
}
