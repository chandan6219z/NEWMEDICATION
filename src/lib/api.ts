import type {
  AuthUser,
  CaretakerDashboardData,
  DoseLogEntry,
  Medication,
  PatientPortalData,
  ResidentDetailData,
} from '../types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'CareNest');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      (payload && typeof payload.error === 'string' && payload.error) ||
      'Something went wrong. Please try again.';
    const code = payload && typeof payload.code === 'string' ? payload.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return payload as T;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const res = await apiRequest<{ user: AuthUser | null }>('/api/auth/me');
  return res.user;
}

export async function signupCaretaker(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthUser> {
  const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setAuthToken(res.token);
  return res.user;
}

export async function loginCaretaker(input: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login/caretaker', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setAuthToken(res.token);
  return res.user;
}

export async function loginPatient(input: {
  identifier: string;
  pin: string;
}): Promise<AuthUser> {
  const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login/patient', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setAuthToken(res.token);
  return res.user;
}

export async function exchangeFirebaseIdToken(idToken: string): Promise<AuthUser> {
  const headers = new Headers({
    Authorization: `Bearer ${idToken}`,
    'X-Requested-With': 'CareNest',
  });
  const response = await fetch('/api/auth/firebase', {
    method: 'POST',
    headers,
    credentials: 'include',
  });
  const payload = (await response.json()) as { token?: string; user?: AuthUser; error?: string };
  if (!response.ok || !payload.user || !payload.token) {
    throw new ApiError(payload.error || 'Google sign-in failed.', response.status);
  }
  setAuthToken(payload.token);
  return payload.user;
}

export async function demoLogin(role: 'caretaker' | 'patient'): Promise<AuthUser> {
  const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/demo', {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
  setAuthToken(res.token);
  return res.user;
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  } finally {
    setAuthToken(null);
  }
}

export async function fetchCaretakerDashboard(): Promise<CaretakerDashboardData> {
  return apiRequest<CaretakerDashboardData>('/api/residents');
}

export async function createResident(input: {
  fullName: string;
  age: number;
  roomNumber: string;
  emergencyContact: string;
  allergiesNotes: string;
  patientLoginCode?: string;
  patientPin: string;
}): Promise<{
  resident: {
    id: number;
    fullName: string;
    roomNumber: string;
    patientLoginCode: string;
  };
}> {
  return apiRequest('/api/residents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchResidentDetail(residentId: number): Promise<ResidentDetailData> {
  return apiRequest<ResidentDetailData>(`/api/residents/${residentId}`);
}

export async function deleteResident(residentId: number): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/residents/${residentId}`, {
    method: 'DELETE',
  });
}

export async function createMedication(
  residentId: number,
  input: {
    medicineName: string;
    scheduledTime: string;
    unitsPerServing: number;
    dosagePerServing?: string;
    availableQuantity: number;
    unitType: string;
    frequency: string;
    notes?: string;
  },
): Promise<{ medication: Medication }> {
  return apiRequest(`/api/residents/${residentId}/medications`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateMedication(
  medicationId: number,
  input: {
    medicineName: string;
    scheduledTime: string;
    unitsPerServing: number;
    dosagePerServing?: string;
    availableQuantity: number;
    unitType: string;
    frequency: string;
    notes?: string;
  },
): Promise<{ medication: Medication }> {
  return apiRequest(`/api/medications/${medicationId}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteMedication(medicationId: number): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/medications/${medicationId}`, {
    method: 'DELETE',
  });
}

export async function confirmDose(
  medicationId: number,
): Promise<{ medication: Medication; log: DoseLogEntry }> {
  return apiRequest(`/api/medications/${medicationId}/confirm`, {
    method: 'POST',
  });
}

export async function refillMedication(
  medicationId: number,
  addQuantity: number,
): Promise<{ medication: Medication }> {
  return apiRequest(`/api/medications/${medicationId}/refill`, {
    method: 'POST',
    body: JSON.stringify({ addQuantity }),
  });
}

export async function fetchPatientPortal(): Promise<PatientPortalData> {
  return apiRequest<PatientPortalData>('/api/patient/me');
}
