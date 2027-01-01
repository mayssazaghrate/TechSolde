import axios from 'axios';
import { serviceUrls } from '../utils/service-config.js';

export const adminLogin = import.meta.env.VITE_ADMIN_LOGIN === 'true';

export function signOut() {
  sessionStorage.removeItem('adminToken');
  window.location.reload();
}

export function getServiceApiClient(service) {
  const baseURL = serviceUrls[service];
  if (!baseURL) throw new Error(`Configure an API URL for the "${service}" service.`);
  const client = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' }, timeout: 10000 });
  if (['alerts', 'promotions'].includes(service) && adminLogin) {
    client.interceptors.request.use((config) => {
      const token = sessionStorage.getItem('adminToken');
      if (token) config.headers.Authorization = 'Bearer ' + token;
      return config;
    });
    client.interceptors.response.use(undefined, (error) => {
      if (error.response?.status === 401 && sessionStorage.getItem('adminToken')) signOut();
      return Promise.reject(error);
    });
  }
  return client;
}

export const promotionApi = getServiceApiClient('promotions');

export function getApiErrorMessage(error, serviceName = 'Promotion Service') {
  if (error.response?.data?.error?.message) return error.response.data.error.message;
  if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (!error.response) return `Cannot reach the ${serviceName}. Check that it is running.`;
  return 'Something went wrong. Please try again.';
}
