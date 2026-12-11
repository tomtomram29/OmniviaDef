import { Router } from 'express';
import { authenticate, requireSuperAdmin, requireCompany } from '../../middlewares/auth';
import { checkSubscription } from '../../middlewares/subscription';
import { prisma } from '../../config/database';
import { AuthenticatedRequest } from '../../middlewares/auth';
import { Response, NextFunction } from 'express';

const router = Router();

// Subscription propria azienda
const getMySubscription = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { companyId: req.user!.companyId! },
      include: {
        plan: true,
        payments: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });

    if (!subscription) {
      res.status(404).json({ success: false, message: 'Subscription non trovata.' });
      return;
    }

    const now = new Date();
    let daysRemaining = 0;
    if (subscription.status === 'TRIAL' && subscription.trialEnd) {
      daysRemaining = Math.max(0, Math.ceil((subscription.trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    } else if (subscription.status === 'ACTIVE' && subscription.endDate) {
      daysRemaining = Math.max(0, Math.ceil((subscription.endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    }

    res.json({ success: true, data: { ...subscription, daysRemaining } });
  } catch (error) { next(error); }
};

router.get('/my', authenticate, requireCompany, getMySubscription);
router.get('/mine', authenticate, requireCompany, getMySubscription);

// Richiesta formale upgrade o attivazione da parte dell'Admin aziendale
router.post('/request-upgrade', authenticate, requireCompany, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { planId, notes } = req.body;
    const plan = await prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) {
      res.status(404).json({ success: false, message: 'Piano richiesto non trovato.' });
      return;
    }

    // Registra nell'audit log la richiesta formale per il Super Admin
    await prisma.auditLog.create({
      data: {
        companyId: req.user!.companyId!,
        userId: req.user!.id,
        action: 'SUBSCRIPTION_CHANGE',
        entity: 'SubscriptionRequest',
        description: `Richiesta passaggio al piano ${plan.name} (€${plan.priceMonthly}/mese)${notes ? ': ' + notes : ''}`,
      },
    });

    res.json({
      success: true,
      message: `Richiesta per il piano ${plan.name} inviata con successo al team amministrativo OMNIVIA. Verrai contattato a breve per la conferma e l'attivazione.`,
    });
  } catch (error) { next(error); }
});

// Lista tutte le subscription (Super Admin)
const getAdminSubscriptions = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string || '1');
    const limit = parseInt(req.query.limit as string || '20');
    const skip = (page - 1) * limit;
    const where: any = {};
    if (req.query.status) where.status = req.query.status;

    const [subscriptions, total] = await prisma.$transaction([
      prisma.subscription.findMany({
        where,
        include: {
          company: { select: { id: true, name: true, email: true, status: true } },
          plan: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.subscription.count({ where }),
    ]);

    res.json({ success: true, data: { subscriptions, total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

router.get('/admin/list', authenticate, requireSuperAdmin, getAdminSubscriptions);
router.get('/', authenticate, requireSuperAdmin, getAdminSubscriptions);

// Aggiornamento amministrativo subscription da parte del Super Admin
router.patch('/:companyId', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { status, planId, trialEnd, endDate, startDate } = req.body;
    const data: any = {};
    if (status) data.status = status;
    if (planId) data.planId = planId;
    if (trialEnd) data.trialEnd = new Date(trialEnd);
    if (endDate) data.endDate = new Date(endDate);
    if (startDate) data.startDate = new Date(startDate);

    const updated = await prisma.subscription.update({
      where: { companyId: req.params.companyId },
      data,
      include: { plan: true },
    });

    if (status) {
      await prisma.company.update({
        where: { id: req.params.companyId },
        data: { status: status === 'ACTIVE' ? 'ACTIVE' : status === 'SUSPENDED' ? 'SUSPENDED' : status === 'EXPIRED' ? 'EXPIRED' : 'TRIAL' },
      });
    }

    res.json({ success: true, data: updated, message: 'Subscription aggiornata dal Super Admin.' });
  } catch (error) { next(error); }
});

export default router;
