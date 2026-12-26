import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID for Google Sign-In accounts
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'), // scrypt salt:hash for email/password accounts
  role: text('role').notNull().default('caretaker'), // 'caretaker' | 'patient'
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const residents = pgTable('residents', {
  id: serial('id').primaryKey(),
  caretakerId: integer('caretaker_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  age: integer('age').notNull(),
  roomNumber: text('room_number').notNull(),
  emergencyContact: text('emergency_contact').notNull(),
  allergiesNotes: text('allergies_notes').notNull().default(''),
  patientLoginCode: text('patient_login_code').notNull().unique(),
  patientPinHash: text('patient_pin_hash').notNull(),
  avatarUrl: text('avatar_url'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const medications = pgTable('medications', {
  id: serial('id').primaryKey(),
  residentId: integer('resident_id')
    .references(() => residents.id, { onDelete: 'cascade' })
    .notNull(),
  medicineName: text('medicine_name').notNull(),
  dosagePerServing: text('dosage_per_serving').notNull(),
  unitsPerServing: doublePrecision('units_per_serving').notNull(),
  scheduledTime: text('scheduled_time').notNull(), // HH:MM (24h)
  frequency: text('frequency').notNull().default('Daily'),
  totalInitialQuantity: doublePrecision('total_initial_quantity').notNull(),
  availableQuantity: doublePrecision('available_quantity').notNull(),
  unitType: text('unit_type').notNull().default('Tablets'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const doseLogs = pgTable(
  'dose_logs',
  {
    id: serial('id').primaryKey(),
    medicationId: integer('medication_id')
      .references(() => medications.id, { onDelete: 'cascade' })
      .notNull(),
    residentId: integer('resident_id')
      .references(() => residents.id, { onDelete: 'cascade' })
      .notNull(),
    caretakerId: integer('caretaker_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    scheduledTime: text('scheduled_time').notNull(),
    status: text('status').notNull().default('Taken'), // 'Taken' | 'Pending'
    confirmedAt: timestamp('confirmed_at').defaultNow().notNull(),
    quantityDeducted: doublePrecision('quantity_deducted').notNull(),
  },
  (table) => [
    uniqueIndex('dose_logs_med_date_unique').on(table.medicationId, table.date),
  ],
);

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  role: text('role').notNull(), // 'caretaker' | 'patient'
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  residentId: integer('resident_id').references(() => residents.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  residents: many(residents),
  doseLogs: many(doseLogs),
}));

export const residentsRelations = relations(residents, ({ one, many }) => ({
  caretaker: one(users, {
    fields: [residents.caretakerId],
    references: [users.id],
  }),
  medications: many(medications),
  doseLogs: many(doseLogs),
}));

export const medicationsRelations = relations(medications, ({ one, many }) => ({
  resident: one(residents, {
    fields: [medications.residentId],
    references: [residents.id],
  }),
  doseLogs: many(doseLogs),
}));

export const doseLogsRelations = relations(doseLogs, ({ one }) => ({
  medication: one(medications, {
    fields: [doseLogs.medicationId],
    references: [medications.id],
  }),
  resident: one(residents, {
    fields: [doseLogs.residentId],
    references: [residents.id],
  }),
  caretaker: one(users, {
    fields: [doseLogs.caretakerId],
    references: [users.id],
  }),
}));
