import { Router } from 'express';
import { authenticate, requireSuperAdmin } from '../../middlewares/auth';
import { prisma } from '../../config/database';
import { AuthenticatedRequest } from '../../middlewares/auth';
import { Response, NextFunction } from 'express';
import { auditService } from '../audit/audit.service';

const router = Router();

// Lista piani (pubblica - per pagina pricing e selezione abbonamento)
router.get('/', async (_req, res: Response, next: NextFunction) => {
  try {
    const plans = await prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceMonthly: 'asc' },
    });
    res.json({ success: true, data: plans });
  } catch (error) { next(error); }
});

// Crea piano (solo Super Admin)
router.post('/', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { name, description, priceMonthly, priceYearly, durationDays, maxUsers, maxClients, maxDocuments, features, isActive } = req.body;
    const plan = await prisma.plan.create({
      data: {
        name,
        description,
        priceMonthly: parseFloat(priceMonthly) || 0,
        priceYearly: priceYearly !== undefined && priceYearly !== null && priceYearly !== '' ? parseFloat(priceYearly) : null,
        durationDays: parseInt(durationDays) || 30,
        maxUsers: maxUsers !== undefined && maxUsers !== null && maxUsers !== '' ? parseInt(maxUsers) : null,
        maxClients: maxClients !== undefined && maxClients !== null && maxClients !== '' ? parseInt(maxClients) : null,
        maxDocuments: maxDocuments !== undefined && maxDocuments !== null && maxDocuments !== '' ? parseInt(maxDocuments) : null,
        features: features || {},
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
    });

    await auditService.log({
      userId: req.user!.id,
      action: 'CREATE',
      entity: 'Plan',
      entityId: plan.id,
      description: `Piano creato dal Super Admin: ${plan.name} (€${plan.priceMonthly}/mese)`,
    });

    res.status(201).json({ success: true, data: plan, message: 'Piano creato con successo.' });
  } catch (error) { next(error); }
});

// Aggiorna piano (solo Super Admin)
router.patch('/:id', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const data: any = {};
    if (req.body.name !== undefined) data.name = req.body.name;
    if (req.body.description !== undefined) data.description = req.body.description;
    if (req.body.priceMonthly !== undefined) data.priceMonthly = parseFloat(req.body.priceMonthly);
    if (req.body.priceYearly !== undefined) {
      data.priceYearly = req.body.priceYearly !== null && req.body.priceYearly !== '' ? parseFloat(req.body.priceYearly) : null;
    }
    if (req.body.durationDays !== undefined) data.durationDays = parseInt(req.body.durationDays) || 30;
    if (req.body.maxUsers !== undefined) {
      data.maxUsers = req.body.maxUsers !== null && req.body.maxUsers !== '' ? parseInt(req.body.maxUsers) : null;
    }
    if (req.body.maxClients !== undefined) {
      data.maxClients = req.body.maxClients !== null && req.body.maxClients !== '' ? parseInt(req.body.maxClients) : null;
    }
    if (req.body.maxDocuments !== undefined) {
      data.maxDocuments = req.body.maxDocuments !== null && req.body.maxDocuments !== '' ? parseInt(req.body.maxDocuments) : null;
    }
    if (req.body.features !== undefined) data.features = req.body.features;
    if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

    const oldPlan = await prisma.plan.findUnique({ where: { id: req.params.id } });
    const plan = await prisma.plan.update({ where: { id: req.params.id }, data });

    await auditService.log({
      userId: req.user!.id,
      action: 'UPDATE',
      entity: 'Plan',
      entityId: plan.id,
      oldData: oldPlan ? { name: oldPlan.name, priceMonthly: oldPlan.priceMonthly } : undefined,
      newData: { name: plan.name, priceMonthly: plan.priceMonthly },
      description: `Parametri piano aggiornati dal Super Admin: ${plan.name} (€${plan.priceMonthly}/mese)`,
    });

    res.json({ success: true, data: plan, message: 'Piano aggiornato con successo.' });
  } catch (error) { next(error); }
});

// Elimina/Disattiva piano (solo Super Admin)
router.delete('/:id', authenticate, requireSuperAdmin, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const plan = await prisma.plan.update({ where: { id: req.params.id }, data: { isActive: false } });
    await auditService.log({
      userId: req.user!.id,
      action: 'DELETE',
      entity: 'Plan',
      entityId: plan.id,
      description: `Piano disattivato dal Super Admin: ${plan.name}`,
    });
    res.json({ success: true, message: 'Piano disattivato.' });
  } catch (error) { next(error); }
});

export default router;
