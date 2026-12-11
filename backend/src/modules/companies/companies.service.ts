import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/database';
import { config } from '../../config/env';
import { AppError } from '../../middlewares/errorHandler';
import { auditService } from '../audit/audit.service';
import { emailService } from '../../services/email.service';
import { CompanyStatus, SubscriptionStatus, UserRole } from '@prisma/client';

export interface CreateCompanyWithAdminInput {
  companyName: string;
  companyEmail?: string;
  vatNumber?: string;
  fiscalCode?: string;
  phone?: string;
  address?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
  planId?: string;
  subscriptionType?: 'TRIAL' | 'ACTIVE';
  trialDays?: number;
  endDate?: string;
}

export const hashActivationToken = (rawToken: string): string => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

const generateUniqueSlug = async (name: string): Promise<string> => {
  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'azienda';
  let slug = baseSlug;
  let existing = await prisma.company.findUnique({ where: { slug } });
  if (existing) {
    slug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
    existing = await prisma.company.findUnique({ where: { slug } });
    if (existing) {
      slug = `${baseSlug}-${Date.now()}`;
    }
  }
  return slug;
};

const buildActivationUrl = (rawToken: string): string => {
  const baseUrl = config.FRONTEND_URL.replace(/\/$/, '');
  return `${baseUrl}/?activationToken=${encodeURIComponent(rawToken)}`;
};

export const companiesService = {
  // ============================================================
  // SUPER ADMIN — Lista tutte le aziende
  // ============================================================
  async listAll(page = 1, limit = 20, filters?: { status?: CompanyStatus; search?: string }) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [companies, total] = await prisma.$transaction([
      prisma.company.findMany({
        where,
        include: {
          subscription: { include: { plan: true } },
          companyUsers: {
            where: { role: UserRole.ADMIN },
            include: {
              user: { select: { email: true, isActive: true, emailVerified: true } },
            },
            orderBy: { joinedAt: 'asc' },
            take: 1,
          },
          _count: { select: { companyUsers: true, clients: true, invoices: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.company.count({ where }),
    ]);

    return { companies, total, page, limit, pages: Math.ceil(total / limit) };
  },

  // ============================================================
  // SUPER ADMIN — Dettaglio azienda
  // ============================================================
  async getById(companyId: string) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        subscription: { include: { plan: true, payments: { orderBy: { createdAt: 'desc' }, take: 10 } } },
        companyUsers: {
          include: { user: { select: { id: true, firstName: true, lastName: true, email: true, lastLoginAt: true, isActive: true } } },
          orderBy: { joinedAt: 'asc' },
        },
        _count: {
          select: {
            clients: true,
            suppliers: true,
            products: true,
            services: true,
            tasks: true,
            quotes: true,
            invoices: true,
            documents: true,
          },
        },
      },
    });

    if (!company) throw new AppError('Azienda non trovata.', 404);
    return company;
  },

  // ============================================================
  // SUPER ADMIN — Statistiche dashboard
  // ============================================================
  async getDashboardStats() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalCompanies,
      trialCompanies,
      activeCompanies,
      expiredCompanies,
      suspendedCompanies,
      cancelledCompanies,
      newCompaniesLast30Days,
      totalUsers,
      subscriptionsExpiringSoon,
    ] = await prisma.$transaction([
      prisma.company.count(),
      prisma.company.count({ where: { status: 'TRIAL' } }),
      prisma.company.count({ where: { status: 'ACTIVE' } }),
      prisma.company.count({ where: { status: 'EXPIRED' } }),
      prisma.company.count({ where: { status: 'SUSPENDED' } }),
      prisma.company.count({ where: { status: 'CANCELLED' } }),
      prisma.company.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
      prisma.user.count({ where: { role: { not: 'SUPER_ADMIN_OMNIVIA' } } }),
      prisma.subscription.count({
        where: {
          OR: [
            { status: 'TRIAL', trialEnd: { lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000), gte: now } },
            { status: 'ACTIVE', endDate: { lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000), gte: now } },
          ],
        },
      }),
    ]);

    // Crescita aziende negli ultimi 6 mesi
    const growthData = [];
    for (let i = 5; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const count = await prisma.company.count({
        where: { createdAt: { gte: monthStart, lte: monthEnd } },
      });
      growthData.push({
        month: monthStart.toLocaleDateString('it-IT', { month: 'short', year: 'numeric' }),
        count,
      });
    }

    return {
      companies: {
        total: totalCompanies,
        trial: trialCompanies,
        active: activeCompanies,
        expired: expiredCompanies,
        suspended: suspendedCompanies,
        cancelled: cancelledCompanies,
        newLast30Days: newCompaniesLast30Days,
      },
      users: { total: totalUsers },
      subscriptions: { expiringSoon: subscriptionsExpiringSoon },
      growthData,
    };
  },

  // ============================================================
  // SUPER ADMIN — Sospendi azienda
  // ============================================================
  async suspend(companyId: string, adminUserId: string, reason?: string) {
    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new AppError('Azienda non trovata.', 404);
    if (company.status === 'SUSPENDED') throw new AppError('Azienda già sospesa.', 400);

    await prisma.$transaction([
      prisma.company.update({ where: { id: companyId }, data: { status: 'SUSPENDED' } }),
      prisma.subscription.updateMany({
        where: { companyId },
        data: { status: SubscriptionStatus.SUSPENDED },
      }),
    ]);

    await auditService.log({
      userId: adminUserId,
      companyId,
      action: 'SUSPEND',
      entity: 'Company',
      entityId: companyId,
      oldData: { status: company.status },
      newData: { status: 'SUSPENDED' },
      description: reason || 'Azienda sospesa dal Super Admin',
    });
  },

  // ============================================================
  // SUPER ADMIN — Riattiva azienda
  // ============================================================
  async reactivate(companyId: string, adminUserId: string, endDate?: Date) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { subscription: true },
    });
    if (!company) throw new AppError('Azienda non trovata.', 404);

    const oldStatus = company.status;
    const now = new Date();
    const newEndDate = endDate || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.company.update({ where: { id: companyId }, data: { status: 'ACTIVE' } }),
      prisma.subscription.updateMany({
        where: { companyId },
        data: {
          status: SubscriptionStatus.ACTIVE,
          startDate: now,
          endDate: newEndDate,
        },
      }),
    ]);

    await auditService.log({
      userId: adminUserId,
      companyId,
      action: 'REACTIVATE',
      entity: 'Company',
      entityId: companyId,
      oldData: { status: oldStatus },
      newData: { status: 'ACTIVE', endDate: newEndDate },
      description: 'Azienda riattivata dal Super Admin',
    });
  },

  // ============================================================
  // SUPER ADMIN — Estendi trial
  // ============================================================
  async extendTrial(companyId: string, adminUserId: string, additionalDays: number) {
    const subscription = await prisma.subscription.findUnique({ where: { companyId } });
    if (!subscription) throw new AppError('Subscription non trovata.', 404);

    const currentTrialEnd = subscription.trialEnd || new Date();
    const newTrialEnd = new Date(Math.max(currentTrialEnd.getTime(), Date.now()));
    newTrialEnd.setDate(newTrialEnd.getDate() + additionalDays);

    await prisma.$transaction([
      prisma.subscription.update({
        where: { companyId },
        data: { status: SubscriptionStatus.TRIAL, trialEnd: newTrialEnd },
      }),
      prisma.company.update({ where: { id: companyId }, data: { status: 'TRIAL' } }),
    ]);

    await auditService.log({
      userId: adminUserId,
      companyId,
      action: 'EXTEND_TRIAL',
      entity: 'Subscription',
      entityId: subscription.id,
      newData: { newTrialEnd, additionalDays },
      description: `Trial esteso di ${additionalDays} giorni`,
    });
  },

  // ============================================================
  // SUPER ADMIN — Termina trial
  // ============================================================
  async terminateTrial(companyId: string, adminUserId: string) {
    const subscription = await prisma.subscription.findUnique({ where: { companyId } });
    if (!subscription) throw new AppError('Subscription non trovata.', 404);

    await prisma.$transaction([
      prisma.subscription.update({
        where: { companyId },
        data: { status: SubscriptionStatus.EXPIRED, trialEnd: new Date() },
      }),
      prisma.company.update({ where: { id: companyId }, data: { status: 'EXPIRED' } }),
    ]);

    await auditService.log({
      userId: adminUserId,
      companyId,
      action: 'SUBSCRIPTION_CHANGE',
      entity: 'Subscription',
      entityId: subscription.id,
      description: 'Periodo di prova terminato manualmente dal Super Admin',
    });
  },

  // ============================================================
  // SUPER ADMIN — Cambia piano
  // ============================================================
  async changePlan(companyId: string, planId: string, adminUserId: string) {
    const plan = await prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new AppError('Piano non trovato.', 404);

    const subscription = await prisma.subscription.findUnique({ where: { companyId } });
    const oldPlanId = subscription?.planId;

    await prisma.subscription.update({
      where: { companyId },
      data: { planId },
    });

    await auditService.log({
      userId: adminUserId,
      companyId,
      action: 'PLAN_CHANGE',
      entity: 'Subscription',
      oldData: { planId: oldPlanId },
      newData: { planId, planName: plan.name },
      description: `Piano cambiato in: ${plan.name}`,
    });
  },

  // ============================================================
  // SUPER ADMIN — Modifica scadenza subscription
  // ============================================================
  async updateSubscriptionEndDate(companyId: string, endDate: Date, adminUserId: string) {
    await prisma.subscription.update({
      where: { companyId },
      data: { endDate, status: SubscriptionStatus.ACTIVE },
    });
    await prisma.company.update({ where: { id: companyId }, data: { status: 'ACTIVE' } });

    await auditService.log({
      userId: adminUserId,
      companyId,
      action: 'SUBSCRIPTION_CHANGE',
      description: `Scadenza aggiornata: ${endDate.toLocaleDateString('it-IT')}`,
    });
  },

  // ============================================================
  // SUPER ADMIN — Aggiorna note interne
  // ============================================================
  async updateInternalNotes(companyId: string, notes: string, adminUserId: string) {
    await prisma.company.update({ where: { id: companyId }, data: { internalNotes: notes } });
  },

  // ============================================================
  // AZIENDA — Aggiorna impostazioni propria azienda
  // ============================================================
  async updateCompanySettings(companyId: string, data: any) {
    const allowed = [
      'name', 'email', 'phone', 'website', 'address', 'city', 'province',
      'postalCode', 'country', 'vatNumber', 'fiscalCode', 'invoicePrefix',
      'quotePrefix', 'defaultVatRate', 'currency',
    ];
    const updateData: any = {};
    for (const key of allowed) {
      if (data[key] !== undefined) updateData[key] = data[key];
    }
    return prisma.company.update({ where: { id: companyId }, data: updateData });
  },

  // ============================================================
  // SUPER ADMIN — Crea nuova azienda + Admin con attivazione email
  // ============================================================
  async createCompanyWithAdmin(input: CreateCompanyWithAdminInput, superAdminId: string) {
    const adminEmail = input.adminEmail.trim().toLowerCase();
    const companyEmail = (input.companyEmail || adminEmail).trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (existingUser) {
      throw new AppError('Email amministratore già registrata nel sistema.', 409);
    }

    let plan = input.planId
      ? await prisma.plan.findUnique({ where: { id: input.planId } })
      : null;

    if (input.planId && !plan) {
      throw new AppError('Piano selezionato non trovato.', 404);
    }

    if (!plan) {
      plan =
        (await prisma.plan.findFirst({ where: { isActive: true }, orderBy: { priceMonthly: 'asc' } })) ||
        (await prisma.plan.findFirst({ orderBy: { priceMonthly: 'asc' } }));
    }

    if (!plan) {
      throw new AppError('Nessun piano disponibile nel sistema.', 400);
    }

    const subscriptionType = input.subscriptionType === 'ACTIVE' ? 'ACTIVE' : 'TRIAL';
    const trialDays = Math.max(1, input.trialDays || config.TRIAL_DURATION_DAYS);
    const now = new Date();
    const trialEnd = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
    const activeEndDate = input.endDate
      ? new Date(input.endDate)
      : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    if (subscriptionType === 'ACTIVE' && Number.isNaN(activeEndDate.getTime())) {
      throw new AppError('Data di scadenza abbonamento non valida.', 400);
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = hashActivationToken(rawToken);
    const tokenExpiresAt = new Date(
      now.getTime() + config.ACTIVATION_TOKEN_TTL_HOURS * 60 * 60 * 1000
    );
    // Password casuale non utilizzabile finché l'Admin non attiva l'account
    const placeholderPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const slug = await generateUniqueSlug(input.companyName);

    const created = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: input.companyName.trim(),
          slug,
          email: companyEmail,
          vatNumber: input.vatNumber?.trim() || undefined,
          fiscalCode: input.fiscalCode?.trim() || undefined,
          phone: input.phone?.trim() || undefined,
          address: input.address?.trim() || undefined,
          city: input.city?.trim() || undefined,
          province: input.province?.trim() || undefined,
          postalCode: input.postalCode?.trim() || undefined,
          status: subscriptionType === 'ACTIVE' ? CompanyStatus.ACTIVE : CompanyStatus.TRIAL,
          invoicePrefix: 'FT',
          quotePrefix: 'PV',
        },
      });

      const adminUser = await tx.user.create({
        data: {
          email: adminEmail,
          passwordHash: placeholderPasswordHash,
          firstName: input.adminFirstName.trim(),
          lastName: input.adminLastName.trim(),
          role: UserRole.ADMIN,
          isActive: false,
          emailVerified: false,
          activationToken: hashedToken,
          activationTokenExpiresAt: tokenExpiresAt,
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          emailVerified: true,
          createdAt: true,
        },
      });

      await tx.companyUser.create({
        data: {
          companyId: company.id,
          userId: adminUser.id,
          role: UserRole.ADMIN,
          isActive: true,
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          companyId: company.id,
          planId: plan!.id,
          status: subscriptionType === 'ACTIVE' ? SubscriptionStatus.ACTIVE : SubscriptionStatus.TRIAL,
          trialStart: subscriptionType === 'TRIAL' ? now : null,
          trialEnd: subscriptionType === 'TRIAL' ? trialEnd : null,
          startDate: subscriptionType === 'ACTIVE' ? now : null,
          endDate: subscriptionType === 'ACTIVE' ? activeEndDate : null,
        },
        include: { plan: true },
      });

      return { company, adminUser, subscription };
    });

    await auditService.log({
      userId: superAdminId,
      companyId: created.company.id,
      action: 'CREATE',
      entity: 'Company',
      entityId: created.company.id,
      description: `Azienda "${created.company.name}" e Admin (${created.adminUser.email}) creati dal Super Admin`,
    });

    const activationUrl = buildActivationUrl(rawToken);
    const emailResult = await emailService.sendAdminActivationEmail({
      to: created.adminUser.email,
      adminName: `${created.adminUser.firstName} ${created.adminUser.lastName}`.trim(),
      companyName: created.company.name,
      activationUrl,
      expiresInHours: config.ACTIVATION_TOKEN_TTL_HOURS,
      planName: plan.name,
      isTrial: subscriptionType === 'TRIAL',
      trialDays: subscriptionType === 'TRIAL' ? trialDays : undefined,
    });

    return {
      company: created.company,
      admin: created.adminUser,
      subscription: created.subscription,
      emailSent: emailResult.sent,
      emailError: emailResult.error,
      activationUrl: emailResult.sent ? undefined : activationUrl,
    };
  },

  // ============================================================
  // SUPER ADMIN — Reinvia email di attivazione Admin aziendale
  // ============================================================
  async resendAdminActivation(companyId: string, superAdminId: string) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        subscription: { include: { plan: true } },
        companyUsers: {
          where: { role: UserRole.ADMIN },
          include: { user: true },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!company) {
      throw new AppError('Azienda non trovata.', 404);
    }

    const pendingAdminLink =
      company.companyUsers.find((cu) => !cu.user.isActive || !cu.user.emailVerified) ||
      company.companyUsers[0];

    if (!pendingAdminLink) {
      throw new AppError('Nessun utente Admin trovato per questa azienda.', 404);
    }

    const adminUser = pendingAdminLink.user;
    if (adminUser.isActive && adminUser.emailVerified) {
      throw new AppError('L\'account Admin di questa azienda è già attivo.', 400);
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = hashActivationToken(rawToken);
    const tokenExpiresAt = new Date(
      Date.now() + config.ACTIVATION_TOKEN_TTL_HOURS * 60 * 60 * 1000
    );

    await prisma.user.update({
      where: { id: adminUser.id },
      data: {
        activationToken: hashedToken,
        activationTokenExpiresAt: tokenExpiresAt,
      },
    });

    await auditService.log({
      userId: superAdminId,
      companyId: company.id,
      action: 'INVITE_USER',
      entity: 'User',
      entityId: adminUser.id,
      description: `Reinvio attivazione Admin (${adminUser.email}) per azienda "${company.name}"`,
    });

    const activationUrl = buildActivationUrl(rawToken);
    const isTrial = company.subscription?.status === SubscriptionStatus.TRIAL;
    const trialDays =
      isTrial && company.subscription?.trialStart && company.subscription?.trialEnd
        ? Math.max(
            1,
            Math.ceil(
              (company.subscription.trialEnd.getTime() -
                company.subscription.trialStart.getTime()) /
                (1000 * 60 * 60 * 24)
            )
          )
        : undefined;

    const emailResult = await emailService.sendAdminActivationEmail({
      to: adminUser.email,
      adminName: `${adminUser.firstName} ${adminUser.lastName}`.trim(),
      companyName: company.name,
      activationUrl,
      expiresInHours: config.ACTIVATION_TOKEN_TTL_HOURS,
      planName: company.subscription?.plan?.name,
      isTrial,
      trialDays,
    });

    return {
      adminEmail: adminUser.email,
      emailSent: emailResult.sent,
      emailError: emailResult.error,
      activationUrl: emailResult.sent ? undefined : activationUrl,
    };
  },

  // ============================================================
  // AZIENDA — Info propria azienda
  // ============================================================
  async getCompanyInfo(companyId: string) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        subscription: { include: { plan: true } },
        _count: {
          select: {
            clients: true,
            suppliers: true,
            products: true,
            services: true,
            tasks: true,
            quotes: true,
            invoices: true,
            documents: true,
          },
        },
      },
    });
    if (!company) throw new AppError('Azienda non trovata.', 404);
    return company;
  },
};
