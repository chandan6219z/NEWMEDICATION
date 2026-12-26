export type UserRole = 'caretaker' | 'patient';

export type StockStatus = 'healthy' | 'low' | 'out_of_stock';

export type UnitType = 'Tablets' | 'Capsules' | 'Drops' | 'ml';

export type FrequencyType =
  | 'Daily'
  | 'Morning'
  | 'Afternoon'
  | 'Evening'
  | 'Morning & Night'
  | 'As Needed';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  residentId?: number | null;
  roomNumber?: string | null;
  patientLoginCode?: string | null;
  avatarUrl?: string | null;
}

export interface DoseLogEntry {
  id: number;
  medicationId: number;
  residentId: number;
  caretakerId: number;
  date: string;
  scheduledTime: string;
  status: 'Taken' | 'Pending';
  confirmedAt: string;
  quantityDeducted: number;
  medicineName?: string;
  unitType?: string;
  dosagePerServing?: string;
}

export interface Medication {
  id: number;
  residentId: number;
  medicineName: string;
  dosagePerServing: string;
  unitsPerServing: number;
  scheduledTime: string;
  frequency: FrequencyType | string;
  totalInitialQuantity: number;
  availableQuantity: number;
  unitType: UnitType | string;
  notes: string | null;
  takenToday: boolean;
  takenAtToday: string | null;
  stockStatus: StockStatus;
  servingsLeft: number;
}

export interface ResidentSummary {
  id: number;
  caretakerId: number;
  fullName: string;
  age: number;
  roomNumber: string;
  emergencyContact: string;
  allergiesNotes: string;
  patientLoginCode: string;
  avatarUrl: string | null;
  totalMedicines: number;
  dosesTakenToday: number;
  dosesPendingToday: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface CaretakerDashboardData {
  summary: {
    totalResidents: number;
    dosesPendingToday: number;
    dosesTakenToday: number;
    stockAlerts: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  residents: ResidentSummary[];
}

export interface ResidentDetailData {
  resident: {
    id: number;
    caretakerId: number;
    fullName: string;
    age: number;
    roomNumber: string;
    emergencyContact: string;
    allergiesNotes: string;
    patientLoginCode: string;
    avatarUrl: string | null;
  };
  medications: Medication[];
  doseLogs: DoseLogEntry[];
  todayDate: string;
}

export interface PatientPortalData {
  resident: {
    id: number;
    fullName: string;
    age: number;
    roomNumber: string;
    allergiesNotes: string;
    patientLoginCode: string;
    avatarUrl: string | null;
  };
  medications: Medication[];
  recentLogs: DoseLogEntry[];
  todayDate: string;
}
