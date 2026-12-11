import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth';
import { prisma } from '../config/database';

export const checkPlanLimit = (resource: 'users' | 'clients' | 'documents') => {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user?.companyId) {
      next();
      return;
    }

    try {
      const subscription = await prisma.subscription.findUnique({
        where: { companyId: req.user.companyId },
        include: { plan: true },
      });

      if (!subscription || !subscription.plan) {
        next();
        return;
      }

      const plan = subscription.plan;

      if (resource === 'users') {
        if (plan.maxUsers !== null && plan.maxUsers !== undefined) {
          const count = await prisma.companyUser.count({
            where: { companyId: req.user.companyId, isActive: true },
          });
          if (count >= plan.maxUsers) {
            res.status(403).json({
              success: false,
              message: `Limite massimo di utenti raggiunto per il tuo piano (${plan.maxUsers}). Effettua l'upgrade per aggiungere altri utenti.`,
              code: 'PLAN_LIMIT_REACHED',
              limit: plan.maxUsers,
              current: count,
            });
            return;
          }
        }
      } else if (resource === 'clients') {
        if (plan.maxClients !== null && plan.maxClients !== undefined) {
          const count = await prisma.client.count({
            where: { companyId: req.user.companyId, isActive: true },
          });
          if (count >= plan.maxClients) {
            res.status(403).json({
              success: false,
              message: `Limite massimo di clienti raggiunto per il tuo piano (${plan.maxClients}). Effettua l'upgrade per aggiungere altri clienti.`,
              code: 'PLAN_LIMIT_REACHED',
              limit: plan.maxClients,
              current: count,
            });
            return;
          }
        }
      } else if (resource === 'documents') {
        if (plan.maxDocuments !== null && plan.maxDocuments !== undefined) {
          const [quotesCount, invoicesCount] = await Promise.all([
            prisma.quote.count({ where: { companyId: req.user.companyId } }),
            prisma.invoice.count({ where: { companyId: req.user.companyId } }),
          ]);
          const totalDocs = quotesCount + invoicesCount;
          if (totalDocs >= plan.maxDocuments) {
            res.status(403).json({
              success: false,
              message: `Limite massimo di documenti raggiunto per il tuo piano (${plan.maxDocuments}). Effettua l'upgrade per creare altri documenti.`,
              code: 'PLAN_LIMIT_REACHED',
              limit: plan.maxDocuments,
              current: totalDocs,
            });
            return;
          }
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export const checkPlanFeature = (featureKey: string) => {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user?.companyId) {
      next();
      return;
    }

    try {
      const subscription = await prisma.subscription.findUnique({
        where: { companyId: req.user.companyId },
        include: { plan: true },
      });

      if (!subscription || !subscription.plan) {
        next();
        return;
      }

      const plan = subscription.plan;
      const features = (plan.features as Record<string, boolean>) || {};

      if (features[featureKey] !== true) {
        res.status(403).json({
          success: false,
          message: `La funzionalità '${featureKey}' non è inclusa nel tuo piano attuale (${plan.name}). Effettua l'upgrade per sbloccarla.`,
          code: 'FEATURE_NOT_INCLUDED',
          feature: featureKey,
          plan: plan.name,
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

