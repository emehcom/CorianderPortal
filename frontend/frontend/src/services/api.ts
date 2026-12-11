import axios from 'axios';

// VITE_API_URL may be provided as either the backend origin or its /api URL.
// Normalize it so API requests consistently target the backend's /api routes.
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const backendOrigin = (configuredApiUrl || 'https://corianderportal.onrender.com').replace(/\/+$/, '');
const apiBaseUrl = backendOrigin.endsWith('/api') ? backendOrigin : `${backendOrigin}/api`;

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}
