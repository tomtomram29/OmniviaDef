import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { authenticate, requireCompany, requireRole } from '../../middlewares/auth';
import { checkSubscription } from '../../middlewares/subscription';
import { checkPlanLimit } from '../../middlewares/planLimits';
import { prisma } from '../../config/database';
import { AuthenticatedRequest } from '../../middlewares/auth';
import { Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { auditService } from '../audit/audit.service';
import { emailService } from '../../services/email.service';
import { hashVerificationToken, buildVerificationUrl } from '../auth/auth.service';

const router = Router();

router.use(authenticate, requireCompany, checkSubscription);

// Helper to normalize and validate company roles
function normalizeCompanyRole(rawRole: any): UserRole {
  if (!rawRole) return UserRole.EMPLOYEE;
  if (rawRole === 'STAFF') return UserRole.EMPLOYEE;
  if (rawRole === UserRole.ADMIN || rawRole === UserRole.MANAGER || rawRole === UserRole.EMPLOYEE) {
    return rawRole;
  }
  return UserRole.EMPLOYEE;
}

// Lista utenti azienda (ADMIN only)
router.get('/', requireRole(UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.companyUser.findMany({
      where: { companyId: req.user!.companyId! },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            isActive: true,
            emailVerified: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
    res.json({ success: true, data: users });
  } catch (error) { next(error); }
});

// Crea nuovo utente (ADMIN only)
router.post('/', requireRole(UserRole.ADMIN), checkPlanLimit('users'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { email, firstName, lastName, password, role: inputRole } = req.body;

    // Verifica che non si possa creare SUPER_ADMIN
    if (inputRole === UserRole.SUPER_ADMIN_OMNIVIA || inputRole === 'SUPER_ADMIN_OMNIVIA') {
      res.status(403).json({ success: false, message: 'Non puoi creare un Super Admin OMNIVIA.' });
      return;
    }

    const assignedRole = normalizeCompanyRole(inputRole);

    if (!email || !firstName || !lastName || !password) {
      res.status(400).json({ success: false, message: 'Tutti i campi sono obbligatori.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    let user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    let isNewUser = false;
    let rawVerificationToken: string | null = null;

    if (user) {
      if (user.role === UserRole.SUPER_ADMIN_OMNIVIA) {
        res.status(403).json({ success: false, message: 'Impossibile aggiungere un account Super Admin OMNIVIA a un\'azienda.' });
        return;
      }
      // Utente esiste, aggiungi ad azienda se non già presente
      const existing = await prisma.companyUser.findUnique({
        where: { companyId_userId: { companyId: req.user!.companyId!, userId: user.id } },
      });
      if (existing) {
        res.status(409).json({ success: false, message: 'Utente già presente in questa azienda.' });
        return;
      }
    } else {
      isNewUser = true;
      const passwordHash = await bcrypt.hash(password, 12);
      rawVerificationToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = hashVerificationToken(rawVerificationToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          firstName: String(firstName).trim(),
          lastName: String(lastName).trim(),
          passwordHash,
          role: assignedRole,
          isActive: true,
          emailVerified: false,
          emailVerificationToken: hashedToken,
          emailVerificationExpiresAt: expiresAt,
        },
      });
    }

    const companyUser = await prisma.companyUser.create({
      data: { companyId: req.user!.companyId!, userId: user.id, role: assignedRole },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            isActive: true,
            emailVerified: true,
          },
        },
      },
    });

    let emailSent = true;
    let emailError: string | undefined;
    if (isNewUser && rawVerificationToken) {
      const emailResult = await emailService.sendVerificationEmail({
        to: user.email,
        firstName: user.firstName,
        verificationUrl: buildVerificationUrl(rawVerificationToken),
      });
      emailSent = emailResult.sent;
      emailError = emailResult.error;
      if (!emailResult.sent) {
        console.error(`[USERS] Invio email di verifica fallito per ${user.email}: ${emailResult.error}`);
      }
    }

    await auditService.log({
      userId: req.user!.id,
      companyId: req.user!.companyId!,
      action: 'INVITE_USER',
      entity: 'User',
      entityId: user.id,
      description: `Nuovo utente creato con ruolo ${assignedRole}: ${normalizedEmail}`,
    });

    res.status(201).json({
      success: true,
      data: { ...companyUser, emailSent, emailError },
      message: isNewUser
        ? emailSent
          ? 'Collaboratore creato! È stata inviata un\'email di verifica al suo indirizzo.'
          : 'Collaboratore creato in attesa di verifica email. Configura SMTP o usa il reinvio verifica.'
        : 'Collaboratore aggiunto con successo.',
    });
  } catch (error) { next(error); }
});

// Reinvia email di verifica a un collaboratore non ancora verificato (ADMIN only)
router.post('/:userId/resend-verification', requireRole(UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const cu = await prisma.companyUser.findUnique({
      where: { companyId_userId: { companyId: req.user!.companyId!, userId: req.params.userId } },
      include: { user: true },
    });
    if (!cu) {
      res.status(404).json({ success: false, message: 'Utente non trovato.' });
      return;
    }
    if (cu.user.emailVerified) {
      res.status(400).json({ success: false, message: 'L\'indirizzo email dell\'utente è già verificato.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = hashVerificationToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: cu.user.id },
      data: {
        emailVerificationToken: hashedToken,
        emailVerificationExpiresAt: expiresAt,
      },
    });

    const emailResult = await emailService.sendVerificationEmail({
      to: cu.user.email,
      firstName: cu.user.firstName,
      verificationUrl: buildVerificationUrl(rawToken),
    });

    res.json({
      success: true,
      data: {
        email: cu.user.email,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
      },
      message: emailResult.sent
        ? `Email di verifica reinviata a ${cu.user.email}.`
        : 'Impossibile inviare l\'email di verifica (verifica configurazione SMTP).',
    });
  } catch (error) { next(error); }
});

// Aggiorna ruolo utente (ADMIN only)
router.patch('/:userId/role', requireRole(UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    if (req.params.userId === req.user!.id) {
      res.status(400).json({ success: false, message: 'Non puoi modificare il tuo stesso ruolo amministrativo.' });
      return;
    }

    const { role: inputRole } = req.body;

    // Sicurezza: non permettere di assegnare SUPER_ADMIN
    if (inputRole === UserRole.SUPER_ADMIN_OMNIVIA || inputRole === 'SUPER_ADMIN_OMNIVIA') {
      res.status(403).json({ success: false, message: 'Non puoi assegnare il ruolo Super Admin OMNIVIA.' });
      return;
    }

    const assignedRole = normalizeCompanyRole(inputRole);

    const cu = await prisma.companyUser.findUnique({
      where: { companyId_userId: { companyId: req.user!.companyId!, userId: req.params.userId } },
    });
    if (!cu) {
      res.status(404).json({ success: false, message: 'Utente non trovato.' });
      return;
    }

    const updated = await prisma.companyUser.update({
      where: { companyId_userId: { companyId: req.user!.companyId!, userId: req.params.userId } },
      data: { role: assignedRole },
    });

    await auditService.log({
      userId: req.user!.id,
      companyId: req.user!.companyId!,
      action: 'ROLE_CHANGE',
      entity: 'CompanyUser',
      entityId: req.params.userId,
      oldData: { role: cu.role },
      newData: { role: assignedRole },
    });

    res.json({ success: true, data: updated, message: 'Ruolo aggiornato.' });
  } catch (error) { next(error); }
});

// Disattiva utente (ADMIN only)
router.patch('/:userId/toggle-active', requireRole(UserRole.ADMIN), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    // Non permettere di disattivarsi da soli
    if (req.params.userId === req.user!.id) {
      res.status(400).json({ success: false, message: 'Non puoi disattivare il tuo stesso account.' });
      return;
    }

    const cu = await prisma.companyUser.findUnique({
      where: { companyId_userId: { companyId: req.user!.companyId!, userId: req.params.userId } },
    });
    if (!cu) {
      res.status(404).json({ success: false, message: 'Utente non trovato.' });
      return;
    }

    const updated = await prisma.companyUser.update({
      where: { companyId_userId: { companyId: req.user!.companyId!, userId: req.params.userId } },
      data: { isActive: !cu.isActive },
    });

    res.json({ success: true, data: updated, message: `Utente ${updated.isActive ? 'attivato' : 'disattivato'}.` });
  } catch (error) { next(error); }
});

export default router;
