import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  clearSessionCookie,
  hashSecret,
  isTrustedOriginOrCustomHeader,
  normalizeLoginCode,
  parseCookies,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifySecret,
} from './src/lib/security.ts';
import {
  requireAuth,
  requireCaretaker,
  requirePatient,
  resolveAuthFromRequest,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  confirmDoseGiven,
  createCaretakerAccount,
  createMedicationForResident,
  createResidentForCaretaker,
  createSessionRecord,
  deleteMedicationForCaretaker,
  deleteResidentForCaretaker,
  deleteSessionByRawToken,
  ensureDemoDataSeeded,
  findResidentByLoginIdentifier,
  getCaretakerDashboard,
  getPatientPortalData,
  getResidentDetailForCaretaker,
  getUserByEmail,
  refillMedicationStock,
  updateMedicationForCaretaker,
  upsertFirebaseCaretaker,
} from './src/db/queries.ts';
import { formatServingLabel, normalizeTimeTo24h } from './src/utils/medicationLogic.ts';

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Validation Schemas
const caretakerSignupSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
});

const caretakerLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const patientLoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your Room Number, Name, or Resident ID.'),
  pin: z.string().trim().min(4, 'PIN must be at least 4 characters.').max(24),
});

const demoLoginSchema = z.object({
  role: z.enum(['caretaker', 'patient']),
});

const createResidentSchema = z.object({
  fullName: z.string().trim().min(2, 'Resident name is required.').max(120),
  age: z.coerce.number().int().min(18, 'Age must be 18 or older.').max(120, 'Enter a valid age.'),
  roomNumber: z.string().trim().min(1, 'Room number is required.').max(24),
  emergencyContact: z.string().trim().min(3, 'Emergency contact is required.').max(160),
  allergiesNotes: z.string().trim().max(500).optional().default(''),
  patientLoginCode: z.string().trim().max(32).optional(),
  patientPin: z.string().trim().min(4, 'PIN must be 4–12 characters.').max(12),
});

const medicationBodySchema = z.object({
  medicineName: z.string().trim().min(2, 'Medicine name is required.').max(140),
  scheduledTime: z.string().trim().min(3, 'Scheduled time is required.').max(16),
  unitsPerServing: z.coerce.number().positive('Serving quantity must be greater than 0.').max(1000),
  dosagePerServing: z.string().trim().max(80).optional(),
  availableQuantity: z.coerce.number().min(0, 'Stock quantity cannot be negative.').max(100000),
  totalInitialQuantity: z.coerce.number().min(0).max(100000).optional(),
  unitType: z.enum(['Tablets', 'Capsules', 'Drops', 'ml']),
  frequency: z
    .enum(['Daily', 'Morning', 'Afternoon', 'Evening', 'Morning & Night', 'As Needed'])
    .optional()
    .default('Daily'),
  notes: z.string().trim().max(400).optional().nullable(),
});

const refillSchema = z.object({
  addQuantity: z.coerce.number().positive('Refill amount must be greater than 0.').max(10000),
});

function parsePositiveId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function generateResidentCode(roomNumber: string): string {
  const cleanedRoom = normalizeLoginCode(roomNumber).slice(0, 8) || 'RM';
  const rand = Math.floor(10 + Math.random() * 89);
  return `${cleanedRoom}-${rand}`;
}

// Health check (does not probe DB)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Auth endpoints
app.get('/api/auth/me', async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveAuthFromRequest(req);
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({ user });
  } catch (error) {
    console.error('Error in GET /api/auth/me:', error);
    res.status(500).json({ error: 'Unable to check sign-in status.' });
  }
});

app.post('/api/auth/signup', async (req, res) => {
  try {
    const parsed = caretakerSignupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sign-up details.' });
      return;
    }

    const existing = await getUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashSecret(parsed.data.password);
    const user = await createCaretakerAccount({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
    });

    const token = await createSessionRecord({ role: 'caretaker', userId: user.id });
    setSessionCookie(res, token);

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'caretaker',
      },
    });
  } catch (error) {
    console.error('Error in POST /api/auth/signup:', error);
    res.status(500).json({ error: 'Could not create your account right now.' });
  }
});

app.post('/api/auth/login/caretaker', async (req, res) => {
  try {
    const parsed = caretakerLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }

    const user = await getUserByEmail(parsed.data.email);
    if (!user || !user.passwordHash || !verifySecret(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const token = await createSessionRecord({ role: 'caretaker', userId: user.id });
    setSessionCookie(res, token);

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'caretaker',
      },
    });
  } catch (error) {
    console.error('Error in POST /api/auth/login/caretaker:', error);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/login/patient', async (req, res) => {
  try {
    const parsed = patientLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login details.' });
      return;
    }

    // Ensure demo residents exist so demo code 101-A / PIN works on very first visit
    await ensureDemoDataSeeded();

    const resident = await findResidentByLoginIdentifier(parsed.data.identifier);
    if (!resident || !verifySecret(parsed.data.pin, resident.patientPinHash)) {
      res.status(401).json({ error: 'Could not match that Room/ID and PIN. Please try again.' });
      return;
    }

    const token = await createSessionRecord({ role: 'patient', residentId: resident.id });
    setSessionCookie(res, token);

    res.json({
      token,
      user: {
        id: resident.id,
        name: resident.fullName,
        email: `${resident.patientLoginCode.toLowerCase()}@resident.carenest`,
        role: 'patient',
        residentId: resident.id,
        roomNumber: resident.roomNumber,
        patientLoginCode: resident.patientLoginCode,
        avatarUrl: resident.avatarUrl,
      },
    });
  } catch (error) {
    console.error('Error in POST /api/auth/login/patient:', error);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/firebase', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const idToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    if (!idToken) {
      res.status(401).json({ error: 'Missing Google sign-in token.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const dbUser = await upsertFirebaseCaretaker({
      uid: decoded.uid,
      email: decoded.email ?? `${decoded.uid}@caretaker.carenest`,
      name: decoded.name ?? decoded.email?.split('@')[0] ?? 'Caretaker',
    });

    const token = await createSessionRecord({ role: 'caretaker', userId: dbUser.id });
    setSessionCookie(res, token);

    res.json({
      token,
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: 'caretaker',
      },
    });
  } catch (error) {
    console.error('Error in POST /api/auth/firebase:', error);
    res.status(401).json({ error: 'Google sign-in could not be verified.' });
  }
});

app.post('/api/auth/demo', async (req, res) => {
  try {
    const parsed = demoLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid demo role.' });
      return;
    }

    const { caretaker, patientResident } = await ensureDemoDataSeeded();

    if (parsed.data.role === 'caretaker') {
      const token = await createSessionRecord({ role: 'caretaker', userId: caretaker.id });
      setSessionCookie(res, token);
      res.json({
        token,
        user: {
          id: caretaker.id,
          name: caretaker.name,
          email: caretaker.email,
          role: 'caretaker',
        },
      });
      return;
    }

    const token = await createSessionRecord({ role: 'patient', residentId: patientResident.id });
    setSessionCookie(res, token);
    res.json({
      token,
      user: {
        id: patientResident.id,
        name: patientResident.fullName,
        email: `${patientResident.patientLoginCode.toLowerCase()}@resident.carenest`,
        role: 'patient',
        residentId: patientResident.id,
        roomNumber: patientResident.roomNumber,
        patientLoginCode: patientResident.patientLoginCode,
        avatarUrl: patientResident.avatarUrl,
      },
    });
  } catch (error) {
    console.error('Error in POST /api/auth/demo:', error);
    res.status(500).json({ error: 'Could not launch demo workspace right now.' });
  }
});

app.post('/api/auth/logout', async (req: AuthRequest, res) => {
  try {
    if (!isTrustedOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'Request origin could not be verified.' });
      return;
    }
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (/^[a-f0-9]{64}$/.test(token)) {
        await deleteSessionByRawToken(token);
      }
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (cookieToken && /^[a-f0-9]{64}$/.test(cookieToken)) {
      await deleteSessionByRawToken(cookieToken);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch (error) {
    console.error('Error in POST /api/auth/logout:', error);
    clearSessionCookie(res);
    res.json({ ok: true });
  }
});

// Caretaker Dashboard & Residents endpoints
app.get('/api/residents', requireAuth, requireCaretaker, async (req: AuthRequest, res) => {
  try {
    const data = await getCaretakerDashboard(req.authUser!.id);
    res.json(data);
  } catch (error) {
    console.error('Error in GET /api/residents:', error);
    res.status(500).json({ error: 'Failed to load residents.' });
  }
});

app.post('/api/residents', requireAuth, requireCaretaker, async (req: AuthRequest, res) => {
  try {
    const parsed = createResidentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid resident details.' });
      return;
    }

    const code = parsed.data.patientLoginCode?.trim()
      ? normalizeLoginCode(parsed.data.patientLoginCode)
      : generateResidentCode(parsed.data.roomNumber);

    const existing = await findResidentByLoginIdentifier(code);
    const finalCode =
      existing && existing.patientLoginCode === code
        ? `${code}-${Math.floor(10 + Math.random() * 89)}`
        : code;

    const created = await createResidentForCaretaker({
      caretakerId: req.authUser!.id,
      fullName: parsed.data.fullName,
      age: parsed.data.age,
      roomNumber: parsed.data.roomNumber,
      emergencyContact: parsed.data.emergencyContact,
      allergiesNotes: parsed.data.allergiesNotes,
      patientLoginCode: finalCode,
      patientPinHash: hashSecret(parsed.data.patientPin),
    });

    res.status(201).json({
      resident: {
        id: created.id,
        caretakerId: created.caretakerId,
        fullName: created.fullName,
        age: created.age,
        roomNumber: created.roomNumber,
        emergencyContact: created.emergencyContact,
        allergiesNotes: created.allergiesNotes,
        patientLoginCode: created.patientLoginCode,
        avatarUrl: created.avatarUrl,
      },
    });
  } catch (error) {
    console.error('Error in POST /api/residents:', error);
    res.status(500).json({ error: 'Failed to add resident.' });
  }
});

app.get('/api/residents/:id', requireAuth, requireCaretaker, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid resident ID.' });
      return;
    }
    const detail = await getResidentDetailForCaretaker(req.authUser!.id, id);
    if (!detail) {
      res.status(404).json({ error: 'Resident not found.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    console.error('Error in GET /api/residents/:id:', error);
    res.status(500).json({ error: 'Failed to load resident profile.' });
  }
});

app.delete('/api/residents/:id', requireAuth, requireCaretaker, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid resident ID.' });
      return;
    }
    const deleted = await deleteResidentForCaretaker(req.authUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Resident not found.' });
      return;
    }
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    console.error('Error in DELETE /api/residents/:id:', error);
    res.status(500).json({ error: 'Failed to remove resident.' });
  }
});

// Medications endpoints (caretaker only)
app.post(
  '/api/residents/:id/medications',
  requireAuth,
  requireCaretaker,
  async (req: AuthRequest, res) => {
    try {
      const residentId = parsePositiveId(req.params.id);
      if (!residentId) {
        res.status(400).json({ error: 'Invalid resident ID.' });
        return;
      }

      const parsed = medicationBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid medication details.',
        });
        return;
      }

      const dosageLabel =
        parsed.data.dosagePerServing?.trim() ||
        formatServingLabel(parsed.data.unitsPerServing, parsed.data.unitType);

      const created = await createMedicationForResident({
        caretakerId: req.authUser!.id,
        residentId,
        medicineName: parsed.data.medicineName,
        dosagePerServing: dosageLabel,
        unitsPerServing: parsed.data.unitsPerServing,
        scheduledTime: normalizeTimeTo24h(parsed.data.scheduledTime),
        frequency: parsed.data.frequency,
        availableQuantity: parsed.data.availableQuantity,
        unitType: parsed.data.unitType,
        notes: parsed.data.notes,
      });

      if (!created) {
        res.status(404).json({ error: 'Resident not found.' });
        return;
      }

      res.status(201).json({ medication: created });
    } catch (error) {
      console.error('Error in POST /api/residents/:id/medications:', error);
      res.status(500).json({ error: 'Failed to add medication.' });
    }
  },
);

app.put('/api/medications/:id', requireAuth, requireCaretaker, async (req: AuthRequest, res) => {
  try {
    const medicationId = parsePositiveId(req.params.id);
    if (!medicationId) {
      res.status(400).json({ error: 'Invalid medication ID.' });
      return;
    }

    const parsed = medicationBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid medication details.',
      });
      return;
    }

    const dosageLabel =
      parsed.data.dosagePerServing?.trim() ||
      formatServingLabel(parsed.data.unitsPerServing, parsed.data.unitType);

    const updated = await updateMedicationForCaretaker({
      caretakerId: req.authUser!.id,
      medicationId,
      medicineName: parsed.data.medicineName,
      dosagePerServing: dosageLabel,
      unitsPerServing: parsed.data.unitsPerServing,
      scheduledTime: normalizeTimeTo24h(parsed.data.scheduledTime),
      frequency: parsed.data.frequency,
      availableQuantity: parsed.data.availableQuantity,
      totalInitialQuantity: parsed.data.totalInitialQuantity,
      unitType: parsed.data.unitType,
      notes: parsed.data.notes,
    });

    if (!updated) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }

    res.json({ medication: updated });
  } catch (error) {
    console.error('Error in PUT /api/medications/:id:', error);
    res.status(500).json({ error: 'Failed to update medication.' });
  }
});

app.delete('/api/medications/:id', requireAuth, requireCaretaker, async (req: AuthRequest, res) => {
  try {
    const medicationId = parsePositiveId(req.params.id);
    if (!medicationId) {
      res.status(400).json({ error: 'Invalid medication ID.' });
      return;
    }

    const deleted = await deleteMedicationForCaretaker(req.authUser!.id, medicationId);
    if (!deleted) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Error in DELETE /api/medications/:id:', error);
    res.status(500).json({ error: 'Failed to delete medication.' });
  }
});

app.post(
  '/api/medications/:id/confirm',
  requireAuth,
  requireCaretaker,
  async (req: AuthRequest, res) => {
    try {
      const medicationId = parsePositiveId(req.params.id);
      if (!medicationId) {
        res.status(400).json({ error: 'Invalid medication ID.' });
        return;
      }

      const result = await confirmDoseGiven({
        caretakerId: req.authUser!.id,
        medicationId,
      });

      if (!result.ok) {
        const statusCode =
          result.code === 'NOT_FOUND' ? 404 : result.code === 'ALREADY_TAKEN' ? 409 : 400;
        res.status(statusCode).json({ error: result.message, code: result.code });
        return;
      }

      res.json({
        medication: result.medication,
        log: result.log,
      });
    } catch (error) {
      console.error('Error in POST /api/medications/:id/confirm:', error);
      res.status(500).json({ error: 'Failed to confirm dose.' });
    }
  },
);

app.post(
  '/api/medications/:id/refill',
  requireAuth,
  requireCaretaker,
  async (req: AuthRequest, res) => {
    try {
      const medicationId = parsePositiveId(req.params.id);
      if (!medicationId) {
        res.status(400).json({ error: 'Invalid medication ID.' });
        return;
      }

      const parsed = refillSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid refill amount.' });
        return;
      }

      const updated = await refillMedicationStock({
        caretakerId: req.authUser!.id,
        medicationId,
        addQuantity: parsed.data.addQuantity,
      });

      if (!updated) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      res.json({ medication: updated });
    } catch (error) {
      console.error('Error in POST /api/medications/:id/refill:', error);
      res.status(500).json({ error: 'Failed to refill stock.' });
    }
  },
);

// Patient (Resident) Read-Only Portal
app.get('/api/patient/me', requireAuth, requirePatient, async (req: AuthRequest, res) => {
  try {
    const data = await getPatientPortalData(req.authUser!.residentId!);
    if (!data) {
      res.status(404).json({ error: 'Resident profile not found.' });
      return;
    }
    res.json(data);
  } catch (error) {
    console.error('Error in GET /api/patient/me:', error);
    res.status(500).json({ error: 'Failed to load your medication schedule.' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareNest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CareNest server:', err);
  process.exit(1);
});
