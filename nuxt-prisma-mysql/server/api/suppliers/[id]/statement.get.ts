import { createError, defineEventHandler, getQuery, getRouterParam } from 'h3';
import { requirePermission } from '../../../utils/crypto';
import { getPrisma, num } from '../../../utils/prisma';

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'manage_partners');
  const id = getRouterParam(event, 'id');
  if (!id) throw createError({ statusCode: 400, statusMessage: 'معرف المورد مطلوب' });
  const query = getQuery(event);
  const fromDate = typeof query.fromDate === 'string' && query.fromDate ? new Date(`${query.fromDate}T00:00:00`) : null;
  const toDate = typeof query.toDate === 'string' && query.toDate ? new Date(`${query.toDate}T23:59:59.999`) : null;

  const prisma = getPrisma();
  const supplier = await prisma.supplier.findUnique({ where: { id } });
  if (!supplier) throw createError({ statusCode: 404, statusMessage: 'المورد غير موجود' });

  const purchases = await prisma.purchaseOrder.findMany({
    where: {
      supplierId: id,
      ...(fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    },
    include: {
      items: true,
      returns: { include: { items: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  return {
    supplier: {
      ...supplier,
      openingBalance: num(supplier.openingBalance),
      balanceOwed: num(supplier.balanceOwed),
    },
    purchases: purchases.map((po) => ({
      id: po.id,
      purchaseNumber: po.purchaseNumber,
      createdAt: po.createdAt,
      supplierInvoiceRef: po.supplierInvoiceRef,
      paymentSource: po.paymentSource,
      grandTotal: num(po.grandTotal),
      paidAmount: num(po.paidAmount),
      remainingDebt: num(po.remainingDebt),
      returnedTotal: num(po.returnedTotal),
      notes: po.notes,
      items: po.items.map((it) => ({
        id: it.id,
        productName: it.productName,
        unit: it.unit,
        quantity: num(it.quantity),
        returnedQuantity: num(it.returnedQuantity),
        unitCost: num(it.unitCost),
        lineTotal: num(it.lineTotal),
      })),
    })),
  };
});
