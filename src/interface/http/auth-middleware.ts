import type { NextFunction, Request, Response } from 'express';
import type { Container } from '../../container';
import type { UserRecord } from '../../domain/ports';

declare global {
  namespace Express {
    interface Request {
      user?: UserRecord;
    }
  }
}

export function authMiddleware(c: Container) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    c.authService
      .userFromToken(token)
      .then((user) => {
        if (!user) {
          res.status(401).json({ error: 'Session expired — please sign in again' });
          return;
        }
        req.user = user;
        next();
      })
      .catch(next);
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.user?.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}
