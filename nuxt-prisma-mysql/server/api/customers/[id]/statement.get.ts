import { createError, defineEventHandler, getQuery, getRouterParam } from 'h3';
import { requirePermission } from '../../../utils/crypto';
import { getPrisma, num } from '../../../utils/prisma';

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'manage_partners');
  const id = getRouterParam(event, 'id');
  if (!id) throw createError({ statusCode: 400, statusMessage: 'معرف العميل مطلوب' });
  const query = getQuery(event);
  const fromDate = typeof query.fromDate === 'string' && query.fromDate ? new Date(`${query.fromDate}T00:00:00`) : null;
  const toDate = typeof query.toDate === 'string' && query.toDate ? new Date(`${query.toDate}T23:59:59.999`) : null;

  const prisma = getPrisma();
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw createError({ statusCode: 404, statusMessage: 'العميل غير موجود' });

  const invoices = await prisma.invoice.findMany({
    where: {
      customerId: id,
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
      allocations: true,
      returns: { include: { items: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const collections = await prisma.paymentTransaction.findMany({
    where: {
      customerId: id,
      invoiceId: null,
      ...(fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    },
    orderBy: { createdAt: 'asc' },
  });

  return {
    customer: {
      ...customer,
      openingBalance: num(customer.openingBalance),
      balanceDue: num(customer.balanceDue),
      totalPurchases: num(customer.totalPurchases),
      creditLimit: num(customer.creditLimit),
      storeCreditBalance: num(customer.storeCreditBalance),
    },
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      createdAt: inv.createdAt,
      paymentMethod: inv.paymentMethod,
      status: inv.status,
      subtotal: num(inv.subtotal),
      discountTotal: num(inv.discountTotal),
      grandTotal: num(inv.grandTotal),
      paidAmount: num(inv.paidAmount),
      returnedTotal: num(inv.returnedTotal),
      notes: inv.notes,
      items: inv.items.map((it) => ({
        id: it.id,
        productName: it.productName,
        sku: it.sku,
        unit: it.unit,
        quantity: num(it.quantity),
        returnedQuantity: num(it.returnedQuantity),
        unitPriceSnapshot: num(it.unitPriceSnapshot),
        discountAmount: num(it.discountAmount),
        lineTotal: num(it.lineTotal),
      })),
    })),
    collections: collections.map((t) => ({
      id: t.id,
      createdAt: t.createdAt,
      amount: num(t.amount),
      treasuryName: t.treasuryName,
      referenceCode: t.referenceCode,
    })),
  };
});
