import { getRecord } from './crud.service.js';
import { ApiError } from '../utils/api-error.js';

// M3 owns scheduled offers and their numeric ids. Keep the existing ObjectId API
// for scans, previews and the original Postman clients.
export async function writeOffer(Model, request) {
  const promotion = Model.modelName === 'Promotion';
  const resource = promotion ? 'promotions' : 'coupons';
  const current = request.params.id ? await getRecord(Model, request.params.id) : {};
  const offer = { ...current, ...request.validatedBody };
  const body = {
    code: offer.code,
    description: offer.description,
    type: offer.discountType === 'percentage' ? 'percent' : 'fixed',
    value: offer.discountValue,
    active: offer.isActive ? 1 : 0,
    startsAt: offer.startDate ?? new Date(0),
    endsAt: promotion ? offer.endDate : offer.expirationDate,
    ...(promotion
      ? { name: offer.title, scope: offer.scope ?? 'all', targetId: offer.targetId }
      : { minAmount: offer.minAmount, maxUses: offer.usageLimit, initialUses: request.validatedBody.usedCount }),
  };
  const path = resource + (current.id ? '/' + current.id : '');
  const response = await fetch(process.env.M3_API_URL + '/' + path, {
    method: request.method,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', authorization: request.get('Authorization') },
  });
  const data = await response.json();
  if (!response.ok) throw new ApiError(response.status, data.error);
  return Model.collection.findOne({ id: data.id });
}
