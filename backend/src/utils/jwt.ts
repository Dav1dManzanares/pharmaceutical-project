import jwt, { type SignOptions } from 'jsonwebtoken';
import { BUSINESS_CONSTANTS, env } from '../config/env.js';
import type { Rol } from '../types/enums.js';

export interface AuthTokenPayload {
  sub: string;
  rol: Rol;
  tokenVersion: number;
}

export const signAuthToken = (payload: AuthTokenPayload, rememberMe = false): string => {
  const options: SignOptions = {
    expiresIn: rememberMe
      ? BUSINESS_CONSTANTS.JWT_REMEMBER_EXPIRES_IN
      : BUSINESS_CONSTANTS.JWT_DEFAULT_EXPIRES_IN,
  };
  return jwt.sign(payload, env.jwtSecret, options);
};

export const verifyAuthToken = (token: string): AuthTokenPayload => {
  return jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
};
