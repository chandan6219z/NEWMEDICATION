import { and, desc, eq, gte, gt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { doseLogs, medications, residents, userSessions, users } from './schema.ts';
import {
  calculateServingsLeft,
  compareScheduledTimes,
  formatTodayDate,
  getStockStatus,
} from '../utils/medicationLogic.ts';
import {
  SESSION_DURATION_MS,
  generateSessionToken,
  hashSecret,
  hashSessionToken,
  normalizeLoginCode,
} from '../lib/security.ts';
import type {
  AuthUser,
  CaretakerDashboardData,
  DoseLogEntry,
  Medication,
  PatientPortalData,
  ResidentDetailData,
  ResidentSummary,
} from '../types.ts';

function sanitizeDbError(context: string, error: unknown): Error {
  console.error(`Database error during ${context}:`, error);
  return new Error('A database error occurred. Please try again.', { cause: error });
}

export const DEMO_CARETAKER_EMAIL = 'sarah.chen@carenest.demo';
export const DEMO_PATIENT_CODE = '101-A';

export const RESIDENT_AVATARS = {
  arthur: '/src/assets/images/avatar_arthur_1798284382327.jpg',
  eleanor: '/src/assets/images/avatar_eleanor_1798284381725.jpg',
  harold: '/src/assets/images/avatar_harold_1798284389156.jpg',
  margaret: '/src/assets/images/avatar_margaret_1798284382412.jpg',
};

function offsetDateYmd(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatTodayDate(d);
}

function buildMedicationDto(
  row: typeof medications.$inferSelect,
  takenLogToday?: typeof doseLogs.$inferSelect,
): Medication {
  const servingsLeft = calculateServingsLeft(row.availableQuantity, row.unitsPerServing);
  const stockStatus = getStockStatus(row.availableQuantity, row.unitsPerServing);
  return {
    id: row.id,
    residentId: row.residentId,
    medicineName: row.medicineName,
    dosagePerServing: row.dosagePerServing,
    unitsPerServing: row.unitsPerServing,
    scheduledTime: row.scheduledTime,
    frequency: row.frequency,
    totalInitialQuantity: row.totalInitialQuantity,
    availableQuantity: row.availableQuantity,
    unitType: row.unitType,
    notes: row.notes,
    takenToday: Boolean(takenLogToday && takenLogToday.status === 'Taken'),
    takenAtToday: takenLogToday ? takenLogToday.confirmedAt.toISOString() : null,
    stockStatus,
    servingsLeft,
  };
}

function buildDoseLogDto(
  log: typeof doseLogs.$inferSelect,
  med?: typeof medications.$inferSelect,
): DoseLogEntry {
  return {
    id: log.id,
    medicationId: log.medicationId,
    residentId: log.residentId,
    caretakerId: log.caretakerId,
    date: log.date,
    scheduledTime: log.scheduledTime,
    status: log.status === 'Pending' ? 'Pending' : 'Taken',
    confirmedAt: log.confirmedAt.toISOString(),
    quantityDeducted: log.quantityDeducted,
    medicineName: med?.medicineName,
    unitType: med?.unitType,
    dosagePerServing: med?.dosagePerServing,
  };
}

async function seedResidentsForCaretaker(caretakerId: number, isDemoSeed: boolean): Promise<void> {
  const suffix = isDemoSeed ? '' : `-${caretakerId}`;
  const pinSeed = (code: string) => hashSecret(code);
  const today = formatTodayDate();
  const yesterday = offsetDateYmd(1);
  const twoDaysAgo = offsetDateYmd(2);

  const sampleResidents = [
    {
      fullName: 'Mr. Arthur Pendelton',
      age: 82,
      roomNumber: '101',
      emergencyContact: 'Claire Pendelton · (555) 234-8910',
      allergiesNotes: 'Allergic to Penicillin. Prefers warm water with morning tablets.',
      patientLoginCode: isDemoSeed ? DEMO_PATIENT_CODE : `101-A${suffix}`,
      patientPinHash: pinSeed('2026'),
      avatarUrl: RESIDENT_AVATARS.arthur,
      meds: [
        {
          medicineName: 'Amlodipine 5mg',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '08:00',
          frequency: 'Daily',
          totalInitialQuantity: 30,
          availableQuantity: 22,
          unitType: 'Tablets',
          notes: 'For blood pressure; check seating posture before standing.',
          takenToday: true,
        },
        {
          medicineName: 'Metformin 500mg',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '12:30',
          frequency: 'Daily',
          totalInitialQuantity: 30,
          availableQuantity: 4, // Low stock!
          unitType: 'Tablets',
          notes: 'Give with lunch to prevent stomach upset.',
          takenToday: false,
        },
        {
          medicineName: 'Vitamin D3 1000 IU',
          dosagePerServing: '1 capsule',
          unitsPerServing: 1,
          scheduledTime: '20:00',
          frequency: 'Evening',
          totalInitialQuantity: 60,
          availableQuantity: 38,
          unitType: 'Capsules',
          notes: 'After evening tea.',
          takenToday: false,
        },
      ],
    },
    {
      fullName: 'Mrs. Eleanor Vance',
      age: 85,
      roomNumber: '104',
      emergencyContact: 'David Vance · (555) 482-1190',
      allergiesNotes: 'No known drug allergies. Uses reading glasses in the morning.',
      patientLoginCode: isDemoSeed ? '104-B' : `104-B${suffix}`,
      patientPinHash: pinSeed('4104'),
      avatarUrl: RESIDENT_AVATARS.eleanor,
      meds: [
        {
          medicineName: 'Levothyroxine 50mcg',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '07:30',
          frequency: 'Morning',
          totalInitialQuantity: 30,
          availableQuantity: 19,
          unitType: 'Tablets',
          notes: '30 minutes before breakfast.',
          takenToday: true,
        },
        {
          medicineName: 'Lisinopril 10mg',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '09:00',
          frequency: 'Daily',
          totalInitialQuantity: 30,
          availableQuantity: 3, // Low stock!
          unitType: 'Tablets',
          notes: 'Daily heart support.',
          takenToday: true,
        },
        {
          medicineName: 'Artificial Tears Solution',
          dosagePerServing: '2 drops',
          unitsPerServing: 2,
          scheduledTime: '19:30',
          frequency: 'Evening',
          totalInitialQuantity: 40,
          availableQuantity: 28,
          unitType: 'Drops',
          notes: 'One drop per eye before bedtime reading.',
          takenToday: false,
        },
      ],
    },
    {
      fullName: 'Mr. Harold Miller',
      age: 77,
      roomNumber: '108',
      emergencyContact: 'Susan Miller · (555) 890-3321',
      allergiesNotes: 'Mild sensitivity to Sulfa medications. Enjoys afternoon garden walks.',
      patientLoginCode: isDemoSeed ? '108-C' : `108-C${suffix}`,
      patientPinHash: pinSeed('5108'),
      avatarUrl: RESIDENT_AVATARS.harold,
      meds: [
        {
          medicineName: 'Atorvastatin 20mg',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '20:30',
          frequency: 'Evening',
          totalInitialQuantity: 30,
          availableQuantity: 24,
          unitType: 'Tablets',
          notes: 'Give after dinner.',
          takenToday: false,
        },
        {
          medicineName: 'Lactulose Oral Syrup',
          dosagePerServing: '10 ml',
          unitsPerServing: 10,
          scheduledTime: '08:30',
          frequency: 'Morning',
          totalInitialQuantity: 150,
          availableQuantity: 0, // Out of stock example!
          unitType: 'ml',
          notes: 'Mix with juice if preferred. Refill requested from pharmacy.',
          takenToday: false,
        },
      ],
    },
    {
      fullName: 'Mrs. Margaret Chen',
      age: 79,
      roomNumber: '112',
      emergencyContact: 'Kevin Chen · (555) 607-7412',
      allergiesNotes: 'Allergic to Aspirin. Prefers soft foods with evening medicines.',
      patientLoginCode: isDemoSeed ? '112-D' : `112-D${suffix}`,
      patientPinHash: pinSeed('6112'),
      avatarUrl: RESIDENT_AVATARS.margaret,
      meds: [
        {
          medicineName: 'Calcium + D3',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '08:30',
          frequency: 'Morning',
          totalInitialQuantity: 60,
          availableQuantity: 44,
          unitType: 'Tablets',
          notes: 'Take with breakfast.',
          takenToday: true,
        },
        {
          medicineName: 'Donepezil 5mg',
          dosagePerServing: '1 tablet',
          unitsPerServing: 1,
          scheduledTime: '21:00',
          frequency: 'Evening',
          totalInitialQuantity: 30,
          availableQuantity: 18,
          unitType: 'Tablets',
          notes: 'Consistent bedtime routine.',
          takenToday: false,
        },
      ],
    },
  ];

  for (const res of sampleResidents) {
    const [insertedResident] = await db
      .insert(residents)
      .values({
        caretakerId,
        fullName: res.fullName,
        age: res.age,
        roomNumber: res.roomNumber,
        emergencyContact: res.emergencyContact,
        allergiesNotes: res.allergiesNotes,
        patientLoginCode: normalizeLoginCode(res.patientLoginCode),
        patientPinHash: res.patientPinHash,
        avatarUrl: res.avatarUrl,
        isDemo: isDemoSeed,
      })
      .returning();

    for (const med of res.meds) {
      const [insertedMed] = await db
        .insert(medications)
        .values({
          residentId: insertedResident.id,
          medicineName: med.medicineName,
          dosagePerServing: med.dosagePerServing,
          unitsPerServing: med.unitsPerServing,
          scheduledTime: med.scheduledTime,
          frequency: med.frequency,
          totalInitialQuantity: med.totalInitialQuantity,
          availableQuantity: med.availableQuantity,
          unitType: med.unitType,
          notes: med.notes,
        })
        .returning();

      // Historical dose logs for the past two days
      if (med.availableQuantity > 0 || med.medicineName === 'Lactulose Oral Syrup') {
        const yDate = new Date();
        yDate.setDate(yDate.getDate() - 1);
        const [h, m] = med.scheduledTime.split(':').map(Number);
        yDate.setHours(h || 8, m || 0, 0, 0);

        await db
          .insert(doseLogs)
          .values({
            medicationId: insertedMed.id,
            residentId: insertedResident.id,
            caretakerId,
            date: yesterday,
            scheduledTime: med.scheduledTime,
            status: 'Taken',
            confirmedAt: yDate,
            quantityDeducted: med.unitsPerServing,
          })
          .onConflictDoNothing();

        const tDate = new Date();
        tDate.setDate(tDate.getDate() - 2);
        tDate.setHours(h || 8, (m || 0) + 4, 0, 0);

        await db
          .insert(doseLogs)
          .values({
            medicationId: insertedMed.id,
            residentId: insertedResident.id,
            caretakerId,
            date: twoDaysAgo,
            scheduledTime: med.scheduledTime,
            status: 'Taken',
            confirmedAt: tDate,
            quantityDeducted: med.unitsPerServing,
          })
          .onConflictDoNothing();
      }

      if (med.takenToday) {
        const now = new Date();
        const [h, m] = med.scheduledTime.split(':').map(Number);
        const takenAt = new Date(now);
        takenAt.setHours(h || 8, (m || 0) + 2, 0, 0);
        if (takenAt > now) {
          takenAt.setTime(now.getTime() - 15 * 60 * 1000);
        }

        await db
          .insert(doseLogs)
          .values({
            medicationId: insertedMed.id,
            residentId: insertedResident.id,
            caretakerId,
            date: today,
            scheduledTime: med.scheduledTime,
            status: 'Taken',
            confirmedAt: takenAt,
            quantityDeducted: med.unitsPerServing,
          })
          .onConflictDoNothing();
      }
    }
  }
}

export async function ensureDemoDataSeeded(): Promise<{
  caretaker: typeof users.$inferSelect;
  patientResident: typeof residents.$inferSelect;
}> {
  try {
    let [caretaker] = await db
      .select()
      .from(users)
      .where(eq(users.email, DEMO_CARETAKER_EMAIL));

    if (!caretaker) {
      const [created] = await db
        .insert(users)
        .values({
          name: 'Sarah Chen',
          email: DEMO_CARETAKER_EMAIL,
          passwordHash: null, // Accessible via Quick Demo button only
          role: 'caretaker',
          isDemo: true,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: { isDemo: true },
        })
        .returning();
      caretaker = created;
    }

    const existingResidents = await db
      .select()
      .from(residents)
      .where(eq(residents.caretakerId, caretaker.id));

    if (existingResidents.length === 0) {
      await seedResidentsForCaretaker(caretaker.id, true);
    }

    let [patientResident] = await db
      .select()
      .from(residents)
      .where(eq(residents.patientLoginCode, DEMO_PATIENT_CODE));

    if (!patientResident) {
      const [first] = await db
        .select()
        .from(residents)
        .where(eq(residents.caretakerId, caretaker.id));
      patientResident = first;
    }

    return { caretaker, patientResident };
  } catch (error) {
    throw sanitizeDbError('ensureDemoDataSeeded', error);
  }
}

export async function createSessionRecord(params: {
  role: 'caretaker' | 'patient';
  userId?: number | null;
  residentId?: number | null;
}): Promise<string> {
  try {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    await db.insert(userSessions).values({
      tokenHash,
      role: params.role,
      userId: params.userId ?? null,
      residentId: params.residentId ?? null,
      expiresAt,
    });
    return rawToken;
  } catch (error) {
    throw sanitizeDbError('createSessionRecord', error);
  }
}

export async function deleteSessionByRawToken(rawToken: string): Promise<void> {
  try {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
  } catch (error) {
    throw sanitizeDbError('deleteSessionByRawToken', error);
  }
}

export async function findSessionUser(rawToken: string): Promise<AuthUser | null> {
  try {
    const tokenHash = hashSessionToken(rawToken);
    const [session] = await db
      .select()
      .from(userSessions)
      .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, new Date())));

    if (!session) return null;

    if (session.role === 'caretaker' && session.userId) {
      const [user] = await db.select().from(users).where(eq(users.id, session.userId));
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'caretaker',
      };
    }

    if (session.role === 'patient' && session.residentId) {
      const [resident] = await db
        .select()
        .from(residents)
        .where(eq(residents.id, session.residentId));
      if (!resident) return null;
      return {
        id: resident.id,
        name: resident.fullName,
        email: `${resident.patientLoginCode.toLowerCase()}@resident.carenest`,
        role: 'patient',
        residentId: resident.id,
        roomNumber: resident.roomNumber,
        patientLoginCode: resident.patientLoginCode,
        avatarUrl: resident.avatarUrl,
      };
    }

    return null;
  } catch (error) {
    throw sanitizeDbError('findSessionUser', error);
  }
}

export async function upsertFirebaseCaretaker(params: {
  uid: string;
  email: string;
  name: string;
}): Promise<typeof users.$inferSelect> {
  try {
    const emailNormalized = params.email.trim().toLowerCase();
    const displayName = params.name.trim() || emailNormalized.split('@')[0] || 'Caretaker';

    const [byUid] = await db.select().from(users).where(eq(users.uid, params.uid));
    if (byUid) {
      const [updated] = await db
        .update(users)
        .set({ email: emailNormalized, name: displayName })
        .where(eq(users.id, byUid.id))
        .returning();
      return updated;
    }

    const [byEmail] = await db.select().from(users).where(eq(users.email, emailNormalized));
    if (byEmail) {
      const [linked] = await db
        .update(users)
        .set({ uid: params.uid, name: byEmail.name || displayName })
        .where(eq(users.id, byEmail.id))
        .returning();
      return linked;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: emailNormalized,
        name: displayName,
        role: 'caretaker',
        isDemo: false,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: emailNormalized, name: displayName },
      })
      .returning();

    return created;
  } catch (error) {
    throw sanitizeDbError('upsertFirebaseCaretaker', error);
  }
}

export async function getUserByEmail(email: string) {
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()));
    return user ?? null;
  } catch (error) {
    throw sanitizeDbError('getUserByEmail', error);
  }
}

export async function createCaretakerAccount(params: {
  name: string;
  email: string;
  passwordHash: string;
}) {
  try {
    const [created] = await db
      .insert(users)
      .values({
        name: params.name.trim(),
        email: params.email.trim().toLowerCase(),
        passwordHash: params.passwordHash,
        role: 'caretaker',
        isDemo: false,
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('createCaretakerAccount', error);
  }
}

export async function findResidentByLoginIdentifier(identifier: string) {
  try {
    const normalized = normalizeLoginCode(identifier);
    const trimmed = identifier.trim().toLowerCase();

    const [byCode] = await db
      .select()
      .from(residents)
      .where(eq(residents.patientLoginCode, normalized));
    if (byCode) return byCode;

    const allResidents = await db.select().from(residents);
    return (
      allResidents.find(
        (r) =>
          r.roomNumber.trim().toLowerCase() === trimmed ||
          r.fullName.trim().toLowerCase() === trimmed ||
          r.fullName.trim().toLowerCase().includes(trimmed),
      ) ?? null
    );
  } catch (error) {
    throw sanitizeDbError('findResidentByLoginIdentifier', error);
  }
}

export async function getCaretakerDashboard(caretakerId: number): Promise<CaretakerDashboardData> {
  try {
    const today = formatTodayDate();
    const resRows = await db
      .select()
      .from(residents)
      .where(eq(residents.caretakerId, caretakerId))
      .orderBy(residents.roomNumber, residents.fullName);

    if (resRows.length === 0) {
      return {
        summary: {
          totalResidents: 0,
          dosesPendingToday: 0,
          dosesTakenToday: 0,
          stockAlerts: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
        },
        residents: [],
      };
    }

    const medRows = await db
      .select()
      .from(medications)
      .innerJoin(residents, eq(medications.residentId, residents.id))
      .where(eq(residents.caretakerId, caretakerId));

    const logRows = await db
      .select()
      .from(doseLogs)
      .where(and(eq(doseLogs.caretakerId, caretakerId), eq(doseLogs.date, today)));

    const takenMedIdsToday = new Set(
      logRows.filter((l) => l.status === 'Taken').map((l) => l.medicationId),
    );

    let totalPending = 0;
    let totalTaken = 0;
    let totalLow = 0;
    let totalOut = 0;

    const summaries: ResidentSummary[] = resRows.map((res) => {
      const myMeds = medRows
        .filter((row) => row.medications.residentId === res.id)
        .map((row) => row.medications);

      let takenToday = 0;
      let pendingToday = 0;
      let lowStockCount = 0;
      let outOfStockCount = 0;

      for (const med of myMeds) {
        const isTaken = takenMedIdsToday.has(med.id);
        if (isTaken) {
          takenToday += 1;
        } else {
          pendingToday += 1;
        }
        const status = getStockStatus(med.availableQuantity, med.unitsPerServing);
        if (status === 'low') lowStockCount += 1;
        if (status === 'out_of_stock') outOfStockCount += 1;
      }

      totalPending += pendingToday;
      totalTaken += takenToday;
      totalLow += lowStockCount;
      totalOut += outOfStockCount;

      return {
        id: res.id,
        caretakerId: res.caretakerId,
        fullName: res.fullName,
        age: res.age,
        roomNumber: res.roomNumber,
        emergencyContact: res.emergencyContact,
        allergiesNotes: res.allergiesNotes,
        patientLoginCode: res.patientLoginCode,
        avatarUrl: res.avatarUrl,
        totalMedicines: myMeds.length,
        dosesTakenToday: takenToday,
        dosesPendingToday: pendingToday,
        lowStockCount,
        outOfStockCount,
      };
    });

    return {
      summary: {
        totalResidents: resRows.length,
        dosesPendingToday: totalPending,
        dosesTakenToday: totalTaken,
        stockAlerts: totalLow + totalOut,
        lowStockCount: totalLow,
        outOfStockCount: totalOut,
      },
      residents: summaries,
    };
  } catch (error) {
    throw sanitizeDbError('getCaretakerDashboard', error);
  }
}

export async function createResidentForCaretaker(params: {
  caretakerId: number;
  fullName: string;
  age: number;
  roomNumber: string;
  emergencyContact: string;
  allergiesNotes: string;
  patientLoginCode: string;
  patientPinHash: string;
}) {
  try {
    const [created] = await db
      .insert(residents)
      .values({
        caretakerId: params.caretakerId,
        fullName: params.fullName.trim(),
        age: params.age,
        roomNumber: params.roomNumber.trim(),
        emergencyContact: params.emergencyContact.trim(),
        allergiesNotes: params.allergiesNotes.trim(),
        patientLoginCode: normalizeLoginCode(params.patientLoginCode),
        patientPinHash: params.patientPinHash,
        avatarUrl: null,
        isDemo: false,
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('createResidentForCaretaker', error);
  }
}

export async function deleteResidentForCaretaker(caretakerId: number, residentId: number) {
  try {
    const [deleted] = await db
      .delete(residents)
      .where(and(eq(residents.id, residentId), eq(residents.caretakerId, caretakerId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    throw sanitizeDbError('deleteResidentForCaretaker', error);
  }
}

export async function getResidentDetailForCaretaker(
  caretakerId: number,
  residentId: number,
): Promise<ResidentDetailData | null> {
  try {
    const [res] = await db
      .select()
      .from(residents)
      .where(and(eq(residents.id, residentId), eq(residents.caretakerId, caretakerId)));

    if (!res) return null;

    const today = formatTodayDate();
    const medRows = await db
      .select()
      .from(medications)
      .where(eq(medications.residentId, res.id));

    const logs = await db
      .select()
      .from(doseLogs)
      .where(eq(doseLogs.residentId, res.id))
      .orderBy(desc(doseLogs.confirmedAt))
      .limit(60);

    const medMap = new Map<number, typeof medications.$inferSelect>();
    for (const m of medRows) medMap.set(m.id, m);

    const todayLogByMedId = new Map<number, typeof doseLogs.$inferSelect>();
    for (const l of logs) {
      if (l.date === today && l.status === 'Taken') {
        todayLogByMedId.set(l.medicationId, l);
      }
    }

    const medDtos = medRows
      .map((m) => buildMedicationDto(m, todayLogByMedId.get(m.id)))
      .sort((a, b) => compareScheduledTimes(a.scheduledTime, b.scheduledTime));

    const logDtos = logs.map((l) => buildDoseLogDto(l, medMap.get(l.medicationId)));

    return {
      resident: {
        id: res.id,
        caretakerId: res.caretakerId,
        fullName: res.fullName,
        age: res.age,
        roomNumber: res.roomNumber,
        emergencyContact: res.emergencyContact,
        allergiesNotes: res.allergiesNotes,
        patientLoginCode: res.patientLoginCode,
        avatarUrl: res.avatarUrl,
      },
      medications: medDtos,
      doseLogs: logDtos,
      todayDate: today,
    };
  } catch (error) {
    throw sanitizeDbError('getResidentDetailForCaretaker', error);
  }
}

export async function createMedicationForResident(params: {
  caretakerId: number;
  residentId: number;
  medicineName: string;
  dosagePerServing: string;
  unitsPerServing: number;
  scheduledTime: string;
  frequency: string;
  availableQuantity: number;
  unitType: string;
  notes?: string | null;
}): Promise<Medication | null> {
  try {
    const [res] = await db
      .select()
      .from(residents)
      .where(and(eq(residents.id, params.residentId), eq(residents.caretakerId, params.caretakerId)));

    if (!res) return null;

    const [created] = await db
      .insert(medications)
      .values({
        residentId: res.id,
        medicineName: params.medicineName.trim(),
        dosagePerServing: params.dosagePerServing.trim(),
        unitsPerServing: params.unitsPerServing,
        scheduledTime: params.scheduledTime,
        frequency: params.frequency,
        totalInitialQuantity: Math.max(params.availableQuantity, params.unitsPerServing),
        availableQuantity: params.availableQuantity,
        unitType: params.unitType,
        notes: params.notes?.trim() || null,
      })
      .returning();

    return buildMedicationDto(created);
  } catch (error) {
    throw sanitizeDbError('createMedicationForResident', error);
  }
}

export async function updateMedicationForCaretaker(params: {
  caretakerId: number;
  medicationId: number;
  medicineName: string;
  dosagePerServing: string;
  unitsPerServing: number;
  scheduledTime: string;
  frequency: string;
  availableQuantity: number;
  totalInitialQuantity?: number;
  unitType: string;
  notes?: string | null;
}): Promise<Medication | null> {
  try {
    const [existing] = await db
      .select({
        med: medications,
        resCaretakerId: residents.caretakerId,
      })
      .from(medications)
      .innerJoin(residents, eq(medications.residentId, residents.id))
      .where(eq(medications.id, params.medicationId));

    if (!existing || existing.resCaretakerId !== params.caretakerId) {
      return null;
    }

    const nextInitial = Math.max(
      params.totalInitialQuantity ?? existing.med.totalInitialQuantity,
      params.availableQuantity,
    );

    const [updated] = await db
      .update(medications)
      .set({
        medicineName: params.medicineName.trim(),
        dosagePerServing: params.dosagePerServing.trim(),
        unitsPerServing: params.unitsPerServing,
        scheduledTime: params.scheduledTime,
        frequency: params.frequency,
        availableQuantity: params.availableQuantity,
        totalInitialQuantity: nextInitial,
        unitType: params.unitType,
        notes: params.notes?.trim() || null,
      })
      .where(eq(medications.id, params.medicationId))
      .returning();

    const today = formatTodayDate();
    const [todayLog] = await db
      .select()
      .from(doseLogs)
      .where(and(eq(doseLogs.medicationId, updated.id), eq(doseLogs.date, today)));

    return buildMedicationDto(updated, todayLog);
  } catch (error) {
    throw sanitizeDbError('updateMedicationForCaretaker', error);
  }
}

export async function deleteMedicationForCaretaker(
  caretakerId: number,
  medicationId: number,
): Promise<boolean> {
  try {
    const [existing] = await db
      .select({
        medId: medications.id,
        resCaretakerId: residents.caretakerId,
      })
      .from(medications)
      .innerJoin(residents, eq(medications.residentId, residents.id))
      .where(eq(medications.id, medicationId));

    if (!existing || existing.resCaretakerId !== caretakerId) {
      return false;
    }

    await db.delete(medications).where(eq(medications.id, medicationId));
    return true;
  } catch (error) {
    throw sanitizeDbError('deleteMedicationForCaretaker', error);
  }
}

export async function refillMedicationStock(params: {
  caretakerId: number;
  medicationId: number;
  addQuantity: number;
}): Promise<Medication | null> {
  try {
    const [existing] = await db
      .select({
        med: medications,
        resCaretakerId: residents.caretakerId,
      })
      .from(medications)
      .innerJoin(residents, eq(medications.residentId, residents.id))
      .where(eq(medications.id, params.medicationId));

    if (!existing || existing.resCaretakerId !== params.caretakerId) {
      return null;
    }

    const newAvailable = existing.med.availableQuantity + params.addQuantity;
    const newTotal = Math.max(existing.med.totalInitialQuantity, newAvailable);

    const [updated] = await db
      .update(medications)
      .set({
        availableQuantity: newAvailable,
        totalInitialQuantity: newTotal,
      })
      .where(eq(medications.id, params.medicationId))
      .returning();

    const today = formatTodayDate();
    const [todayLog] = await db
      .select()
      .from(doseLogs)
      .where(and(eq(doseLogs.medicationId, updated.id), eq(doseLogs.date, today)));

    return buildMedicationDto(updated, todayLog);
  } catch (error) {
    throw sanitizeDbError('refillMedicationStock', error);
  }
}

export type ConfirmDoseResult =
  | { ok: true; medication: Medication; log: DoseLogEntry }
  | { ok: false; code: 'NOT_FOUND' | 'ALREADY_TAKEN' | 'OUT_OF_STOCK'; message: string };

export async function confirmDoseGiven(params: {
  caretakerId: number;
  medicationId: number;
}): Promise<ConfirmDoseResult> {
  try {
    const today = formatTodayDate();

    return await db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          med: medications,
          resCaretakerId: residents.caretakerId,
        })
        .from(medications)
        .innerJoin(residents, eq(medications.residentId, residents.id))
        .where(eq(medications.id, params.medicationId));

      if (!row || row.resCaretakerId !== params.caretakerId) {
        return { ok: false, code: 'NOT_FOUND', message: 'Medication not found.' };
      }

      const [existingLog] = await tx
        .select()
        .from(doseLogs)
        .where(and(eq(doseLogs.medicationId, row.med.id), eq(doseLogs.date, today)));

      if (existingLog && existingLog.status === 'Taken') {
        return {
          ok: false,
          code: 'ALREADY_TAKEN',
          message: 'This dose has already been confirmed for today.',
        };
      }

      // Atomic conditional stock deduction so concurrent requests can never go negative
      const [deducted] = await tx
        .update(medications)
        .set({
          availableQuantity: sql`${medications.availableQuantity} - ${row.med.unitsPerServing}`,
        })
        .where(
          and(
            eq(medications.id, row.med.id),
            gte(medications.availableQuantity, row.med.unitsPerServing),
          ),
        )
        .returning();

      if (!deducted) {
        return {
          ok: false,
          code: 'OUT_OF_STOCK',
          message: 'Out of stock — please refill this medicine before confirming.',
        };
      }

      const [insertedLog] = await tx
        .insert(doseLogs)
        .values({
          medicationId: deducted.id,
          residentId: deducted.residentId,
          caretakerId: params.caretakerId,
          date: today,
          scheduledTime: deducted.scheduledTime,
          status: 'Taken',
          confirmedAt: new Date(),
          quantityDeducted: deducted.unitsPerServing,
        })
        .returning();

      return {
        ok: true,
        medication: buildMedicationDto(deducted, insertedLog),
        log: buildDoseLogDto(insertedLog, deducted),
      };
    });
  } catch (error) {
    throw sanitizeDbError('confirmDoseGiven', error);
  }
}

export async function getPatientPortalData(residentId: number): Promise<PatientPortalData | null> {
  try {
    const [res] = await db.select().from(residents).where(eq(residents.id, residentId));
    if (!res) return null;

    const today = formatTodayDate();
    const medRows = await db
      .select()
      .from(medications)
      .where(eq(medications.residentId, res.id));

    const logs = await db
      .select()
      .from(doseLogs)
      .where(eq(doseLogs.residentId, res.id))
      .orderBy(desc(doseLogs.confirmedAt))
      .limit(20);

    const medMap = new Map<number, typeof medications.$inferSelect>();
    for (const m of medRows) medMap.set(m.id, m);

    const todayLogByMedId = new Map<number, typeof doseLogs.$inferSelect>();
    for (const l of logs) {
      if (l.date === today && l.status === 'Taken') {
        todayLogByMedId.set(l.medicationId, l);
      }
    }

    const medDtos = medRows
      .map((m) => buildMedicationDto(m, todayLogByMedId.get(m.id)))
      .sort((a, b) => compareScheduledTimes(a.scheduledTime, b.scheduledTime));

    const logDtos = logs.map((l) => buildDoseLogDto(l, medMap.get(l.medicationId)));

    return {
      resident: {
        id: res.id,
        fullName: res.fullName,
        age: res.age,
        roomNumber: res.roomNumber,
        allergiesNotes: res.allergiesNotes,
        patientLoginCode: res.patientLoginCode,
        avatarUrl: res.avatarUrl,
      },
      medications: medDtos,
      recentLogs: logDtos,
      todayDate: today,
    };
  } catch (error) {
    throw sanitizeDbError('getPatientPortalData', error);
  }
}
