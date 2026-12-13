import { randomUUID } from 'node:crypto';

export function createOrder(
  userId,
  items,
  totalsByCurrency,
  paymentMethod,
) {
  const singleCurrency =
    totalsByCurrency.length === 1
      ? totalsByCurrency[0]
      : null;

  return {
    id: `CAN-${randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`,
    gameIds: items.map((item) => item.gameId),
    paymentMethod,
    createdAt: new Date().toISOString(),
    userId,
    items: items.map(({ gameSnapshot, ...entry }) => ({
      ...entry,
      game: structuredClone(gameSnapshot),
    })),

    // Mantidos para compatibilidade quando houver apenas uma moeda.
    total: singleCurrency?.total ?? null,
    currency: singleCurrency?.currency ?? null,

    // Totais separados, sem conversão cambial.
    totalsByCurrency,
    status: 'approved',
    paymentNote:
      'Pedido acadêmico simulado; nenhum pagamento real foi realizado.',
  };
}
