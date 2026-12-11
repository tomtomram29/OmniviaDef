import { Router } from 'express';
import { authenticate, requireCompany, requireRole } from '../../middlewares/auth';
import { checkSubscription } from '../../middlewares/subscription';
import { prisma } from '../../config/database';
import { AuthenticatedRequest } from '../../middlewares/auth';
import { Response, NextFunction } from 'express';
import { UserRole, InvoiceStatus } from '@prisma/client';
import { auditService } from '../audit/audit.service';
import { Decimal } from '@prisma/client/runtime/library';

const router = Router();
router.use(authenticate, requireCompany, checkSubscription, requireRole(UserRole.ADMIN, UserRole.MANAGER));

// ============================================================
// Lista pagamenti di una fattura
// ============================================================
router.get('/invoice/:invoiceId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    // Verifica che la fattura appartenga all'azienda
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.invoiceId, companyId: req.user!.companyId! },
    });
    if (!invoice) { res.status(404).json({ success: false, message: 'Fattura non trovata.' }); return; }

    const payments = await prisma.invoicePayment.findMany({
      where: { invoiceId: req.params.invoiceId },
      orderBy: { paidAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        payments,
        invoiceTotal: invoice.total,
        paidAmount: invoice.paidAmount,
        remainingAmount: invoice.remainingAmount,
      },
    });
  } catch (error) { next(error); }
});

// ============================================================
// Registra pagamento
// ============================================================
router.post('/invoice/:invoiceId', requireRole(UserRole.ADMIN, UserRole.MANAGER), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { amount, method, paidAt, notes } = req.body;

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      res.status(400).json({ success: false, message: 'Importo non valido.' });
      return;
    }

    const paymentAmount = new Decimal(parsedAmount).toDecimalPlaces(2);
    if (paymentAmount.lessThanOrEqualTo(0)) {
      res.status(400).json({ success: false, message: 'Importo non valido.' });
      return;
    }

    const parsedDate = paidAt ? new Date(paidAt) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      res.status(400).json({ success: false, message: 'Data di incasso non valida.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: req.params.invoiceId, companyId: req.user!.companyId! },
      });
      if (!invoice) {
        return { errorStatus: 404, errorMessage: 'Fattura non trovata.' };
      }
      if (invoice.status === 'DRAFT') {
        return { errorStatus: 400, errorMessage: 'Non è possibile registrare pagamenti per una fattura in bozza.' };
      }
      if (invoice.status === 'CANCELLED') {
        return { errorStatus: 400, errorMessage: 'Non è possibile registrare pagamenti per una fattura annullata.' };
      }
      if (invoice.status === 'PAID') {
        return { errorStatus: 400, errorMessage: 'La fattura è già completamente pagata.' };
      }

      const agg = await tx.invoicePayment.aggregate({
        where: { invoiceId: invoice.id },
        _sum: { amount: true },
      });
      const currentPaid = new Decimal(agg._sum.amount?.toString() || invoice.paidAmount.toString() || '0').toDecimalPlaces(2);
      const invoiceTotal = new Decimal(invoice.total.toString()).toDecimalPlaces(2);
      const remaining = invoiceTotal.sub(currentPaid).toDecimalPlaces(2);

      if (remaining.lessThanOrEqualTo(0)) {
        return { errorStatus: 400, errorMessage: 'La fattura è già completamente pagata.' };
      }

      if (paymentAmount.greaterThan(remaining)) {
        return {
          errorStatus: 400,
          errorMessage: `L'importo supera il residuo (€${remaining.toFixed(2)}). Importo massimo consentito: €${remaining.toFixed(2)}.`,
        };
      }

      const newPaidAmount = currentPaid.add(paymentAmount).toDecimalPlaces(2);
      const rawRemaining = invoiceTotal.sub(newPaidAmount).toDecimalPlaces(2);
      const newRemainingAmount = rawRemaining.lessThan(0) ? new Decimal(0) : rawRemaining;

      let newStatus: InvoiceStatus = invoice.status;
      if (newRemainingAmount.lessThanOrEqualTo(0)) {
        newStatus = 'PAID';
      } else if (newPaidAmount.greaterThan(0)) {
        newStatus = 'PARTIALLY_PAID';
      }

      const payment = await tx.invoicePayment.create({
        data: {
          invoiceId: invoice.id,
          amount: paymentAmount,
          method: method || 'BANK_TRANSFER',
          paidAt: parsedDate,
          notes: notes || null,
        },
      });

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: newPaidAmount,
          remainingAmount: newRemainingAmount,
          status: newStatus,
        },
      });

      return { payment, updatedInvoice, invoice, newStatus, newRemainingAmount };
    });

    if ('errorStatus' in result) {
      res.status(result.errorStatus!).json({ success: false, message: result.errorMessage });
      return;
    }

    const { payment, invoice, newStatus, newRemainingAmount } = result;

    await auditService.log({
      userId: req.user!.id,
      companyId: req.user!.companyId!,
      action: 'CREATE',
      entity: 'InvoicePayment',
      entityId: payment.id,
      description: `Pagamento €${paymentAmount.toFixed(2)} su fattura ${invoice.number}`,
    });

    res.status(201).json({
      success: true,
      data: payment,
      message: `Pagamento di €${paymentAmount.toFixed(2)} registrato. ${newStatus === 'PAID' ? 'Fattura completamente pagata.' : `Residuo: €${newRemainingAmount.toFixed(2)}`}`,
    });
  } catch (error) { next(error); }
});

// ============================================================
// Elimina pagamento (disabilitato per integrità contabile)
// ============================================================
router.delete('/:id', requireRole(UserRole.ADMIN), async (_req: AuthenticatedRequest, res: Response) => {
  res.status(403).json({
    success: false,
    message: 'Gli incassi registrati non possono essere eliminati definitivamente.',
  });
});

export default router;
