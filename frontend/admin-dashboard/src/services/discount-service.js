import { promotionApi } from './api-client.js';

export async function checkDiscount(resource, code, subtotal, redeem = false) {
  const action = redeem ? 'redeem' : 'preview';
  const { data } = await promotionApi.post('/' + resource + '/' + action, { code, subtotal });
  return data.data;
}
