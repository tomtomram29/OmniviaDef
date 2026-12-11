import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { authenticate, requireSuperAdmin, requireRole, requireCompany } from '../../middlewares/auth';
import { checkSubscription } from '../../middlewares/subscription';
import { companiesService } from './companies.service';
import { AuthenticatedRequest } from '../../middlewares/auth';
import { Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { auditService } from '../audit/audit.service';

const router = Router();

// ============================================================
// SUPER ADMIN ROUTES
// ============================================================

// Dashboard stats
const getStatsHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const stats = await companiesService.getDashboardStats();
    res.json({ success: true, data: stats });
  } catch (error) { next(error); }
};
router.get('/admin/stats', authenticate, requireSuperAdmin, getStatsHandler);
router.get('/stats', authenticate, requireSuperAdmin, getStatsHandler);

// Lista tutte le aziende
const listAllHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string || '1');
    const limit = parseInt(req.query.limit as string || '20');
    const filters: any = {};
    if (req.query.status) filters.status = req.query.status;
    if (req.query.search) filters.search = req.query.search;
    const result = await companiesService.listAll(page, limit, filters);
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};
router.get('/admin/list', authenticate, requireSuperAdmin, listAllHandler);
router.get('/', authenticate, requireSuperAdmin, listAllHandler);

// Dettaglio azienda
router.get('/admin/:companyId', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const company = await companiesService.getById(req.params.companyId);
    res.json({ success: true, data: company });
  } catch (error) { next(error); }
});

// Sospendi
router.post('/admin/:companyId/suspend', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await companiesService.suspend(req.params.companyId, req.user!.id, req.body.reason);
    res.json({ success: true, message: 'Azienda sospesa con successo.' });
  } catch (error) { next(error); }
});

// Riattiva
router.post('/admin/:companyId/reactivate', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const endDate = req.body.endDate ? new Date(req.body.endDate) : undefined;
    await companiesService.reactivate(req.params.companyId, req.user!.id, endDate);
    res.json({ success: true, message: 'Azienda riattivata con successo.' });
  } catch (error) { next(error); }
});

// Estendi trial
router.post('/admin/:companyId/extend-trial', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { days } = req.body;
    if (!days || days < 1) {
      res.status(400).json({ success: false, message: 'Specificare il numero di giorni (minimo 1).' });
      return;
    }
    await companiesService.extendTrial(req.params.companyId, req.user!.id, parseInt(days));
    res.json({ success: true, message: `Trial esteso di ${days} giorni.` });
  } catch (error) { next(error); }
});

// Termina trial
router.post('/admin/:companyId/terminate-trial', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await companiesService.terminateTrial(req.params.companyId, req.user!.id);
    res.json({ success: true, message: 'Periodo di prova terminato.' });
  } catch (error) { next(error); }
});

// Utenti azienda (Super Admin)
router.get('/admin/:companyId/users', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const company = await companiesService.getById(req.params.companyId);
    res.json({ success: true, data: company.companyUsers });
  } catch (error) { next(error); }
});

// Cambia piano
router.post('/admin/:companyId/change-plan', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { planId } = req.body;
    if (!planId) {
      res.status(400).json({ success: false, message: 'planId obbligatorio.' });
      return;
    }
    await companiesService.changePlan(req.params.companyId, planId, req.user!.id);
    res.json({ success: true, message: 'Piano aggiornato con successo.' });
  } catch (error) { next(error); }
});

// Aggiorna scadenza
router.post('/admin/:companyId/update-end-date', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { endDate } = req.body;
    if (!endDate) {
      res.status(400).json({ success: false, message: 'endDate obbligatorio.' });
      return;
    }
    await companiesService.updateSubscriptionEndDate(req.params.companyId, new Date(endDate), req.user!.id);
    res.json({ success: true, message: 'Scadenza aggiornata.' });
  } catch (error) { next(error); }
});

// Aggiorna note interne
router.patch('/admin/:companyId/notes', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await companiesService.updateInternalNotes(req.params.companyId, req.body.notes || '', req.user!.id);
    res.json({ success: true, message: 'Note aggiornate.' });
  } catch (error) { next(error); }
});

const createCompanySchema = z.object({
  companyName: z.string().min(2, 'Nome azienda obbligatorio (minimo 2 caratteri)'),
  companyEmail: z.string().email('Email azienda non valida').optional().or(z.literal('')),
  vatNumber: z.string().optional(),
  fiscalCode: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  province: z.string().optional(),
  postalCode: z.string().optional(),
  adminFirstName: z.string().min(2, 'Nome amministratore obbligatorio (minimo 2 caratteri)'),
  adminLastName: z.string().min(2, 'Cognome amministratore obbligatorio (minimo 2 caratteri)'),
  adminEmail: z.string().email('Email amministratore non valida'),
  planId: z.string().optional(),
  subscriptionType: z.enum(['TRIAL', 'ACTIVE']).optional(),
  trialDays: z.coerce.number().int().min(1).max(365).optional(),
  endDate: z.string().optional(),
});

// Crea nuova azienda + Admin aziendale (con invio email di attivazione)
router.post('/admin/create', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = createCompanySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.errors[0]?.message || 'Dati non validi.',
        errors: parsed.error.errors,
      });
      return;
    }

    const result = await companiesService.createCompanyWithAdmin(parsed.data, req.user!.id);
    const message = result.emailSent
      ? 'Azienda e Admin creati con successo. Email di attivazione inviata.'
      : 'Azienda e Admin creati con successo. Invio email non riuscito: usa il link di attivazione manuale.';

    res.status(201).json({
      success: true,
      message,
      data: result,
    });
  } catch (error) { next(error); }
});

// Reinvia email di attivazione Admin aziendale
router.post('/admin/:companyId/resend-activation', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await companiesService.resendAdminActivation(req.params.companyId, req.user!.id);
    const message = result.emailSent
      ? `Email di attivazione reinviata a ${result.adminEmail}.`
      : `Impossibile inviare l'email SMTP: usa il link di attivazione manuale.`;

    res.json({
      success: true,
      message,
      data: result,
    });
  } catch (error) { next(error); }
});

// Crea nuovo account Super Admin autorizzato (esclusivo a Super Admin già autorizzato)
router.post('/admin/superadmins', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { email, password, firstName, lastName } = req.body;
    if (!email || !password || !firstName || !lastName) {
      res.status(400).json({ success: false, message: 'Tutti i campi (email, password, firstName, lastName) sono obbligatori.' });
      return;
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ success: false, message: 'Email già registrata.' });
      return;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const newAdmin = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName,
        lastName,
        role: UserRole.SUPER_ADMIN_OMNIVIA,
        isActive: true,
        emailVerified: true,
      },
      select: { id: true, email: true, firstName: true, lastName: true, role: true, createdAt: true },
    });

    await auditService.log({
      userId: req.user!.id,
      action: 'CREATE',
      entity: 'SuperAdmin',
      entityId: newAdmin.id,
      description: `Nuovo account Super Admin autorizzato creato: ${email}`,
    });

    res.status(201).json({ success: true, data: newAdmin, message: 'Super Admin autorizzato creato con successo.' });
  } catch (error) { next(error); }
});

// ============================================================
// COMPANY SELF-MANAGEMENT ROUTES
// ============================================================

// Info propria azienda
const getMyCompany = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const company = await companiesService.getCompanyInfo(req.user!.companyId!);
    res.json({ success: true, data: company });
  } catch (error) { next(error); }
};

router.get('/my', authenticate, requireCompany, checkSubscription, getMyCompany);
router.get('/mine', authenticate, requireCompany, checkSubscription, getMyCompany);

// Aggiorna impostazioni propria azienda (solo ADMIN)
router.patch('/my', authenticate, requireCompany, requireRole(UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const company = await companiesService.updateCompanySettings(req.user!.companyId!, req.body);
    res.json({ success: true, message: 'Impostazioni azienda aggiornate.', data: company });
  } catch (error) { next(error); }
});

export default router;
