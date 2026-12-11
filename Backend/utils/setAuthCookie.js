import jwt from 'jsonwebtoken';
import { environment } from '../config/environment.js';

export function setAuthCookie(res, user) {
  const token = jwt.sign({ sub: user.id }, environment.jwtSecret, { expiresIn: environment.jwtExpiresIn });
  const { exp } = jwt.decode(token);
  res.cookie('accessToken', token, {
    httpOnly: true,
    secure: environment.nodeEnv === 'production',
    sameSite: environment.nodeEnv === 'production' ? 'none' : 'lax',
    path: '/',
    maxAge: Math.max(0, exp * 1000 - Date.now()),
  });
}
