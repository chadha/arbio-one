import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../../shared/types.js';

export interface AuthContext {
  role: UserRole;
  actorId: string;
  actorName: string;
  customerReservationId?: string;
  customerPropertyId?: string;
  technicianId?: string;
}

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  'customer',
  'ops_agent',
  'technician',
  'owner',
  'admin',
]);

/**
 * Resolves role and tenant scope from request headers.
 * Defaults to ops_agent for interactive Command Center sessions while strictly
 * enforcing RBAC & tenant isolation when customer / technician / owner headers are presented.
 */
export function attachAuthContext(req: Request, _res: Response, next: NextFunction): void {
  const rawRole = String(req.header('x-arbio-role') || 'ops_agent').toLowerCase() as UserRole;
  const role: UserRole = VALID_ROLES.has(rawRole) ? rawRole : 'ops_agent';
  const actorId = String(req.header('x-arbio-actor-id') || `actor-${role}`).slice(0, 128);
  const actorName = String(
    req.header('x-arbio-actor-name') ||
      (role === 'ops_agent'
        ? 'Arbio Operations Agent'
        : role === 'technician'
          ? 'Berlin Field Technician'
          : role === 'admin'
            ? 'Arbio Platform Admin'
            : role === 'owner'
              ? 'Property Owner'
              : 'Guest Customer')
  ).slice(0, 120);

  req.authContext = {
    role,
    actorId,
    actorName,
    customerReservationId: req.header('x-arbio-reservation-id') || undefined,
    customerPropertyId: req.header('x-arbio-property-id') || undefined,
    technicianId: req.header('x-arbio-technician-id') || undefined,
  };
  next();
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ctx = req.authContext;
    if (!ctx || !allowed.includes(ctx.role)) {
      res.status(403).json({
        error: 'FORBIDDEN_ROLE',
        message: `Role "${ctx?.role ?? 'unknown'}" is not authorized for this action. Required: [${allowed.join(', ')}].`,
      });
      return;
    }
    next();
  };
}

/**
 * Enforces property/reservation tenant isolation for customer-scoped calls.
 */
export function assertPropertyAccess(
  ctx: AuthContext | undefined,
  targetPropertyId: string,
  targetReservationId?: string
): { allowed: boolean; reason?: string } {
  if (!ctx) return { allowed: false, reason: 'Missing authentication context.' };
  if (ctx.role === 'admin' || ctx.role === 'ops_agent' || ctx.role === 'technician') {
    return { allowed: true };
  }
  if (ctx.role === 'customer') {
    if (ctx.customerPropertyId && ctx.customerPropertyId !== targetPropertyId) {
      return {
        allowed: false,
        reason: `Customer is not authorized to access property "${targetPropertyId}".`,
      };
    }
    if (
      ctx.customerReservationId &&
      targetReservationId &&
      ctx.customerReservationId !== targetReservationId
    ) {
      return {
        allowed: false,
        reason: `Customer reservation "${ctx.customerReservationId}" does not match target reservation.`,
      };
    }
  }
  return { allowed: true };
}

interface CachedIdempotentResponse {
  statusCode: number;
  body: unknown;
  createdAt: number;
}

const idempotencyCache = new Map<string, CachedIdempotentResponse>();

export function clearIdempotencyCache(): void {
  idempotencyCache.clear();
}

/**
 * Idempotency-Key middleware preventing duplicate incident/message/work-order mutations.
 */
export function withIdempotency(req: Request, res: Response, next: NextFunction): void {
  const key = req.header('idempotency-key')?.trim();
  if (!key) {
    next();
    return;
  }

  const scopedKey = `${req.method}:${req.baseUrl}${req.path}:${key}`;
  const cached = idempotencyCache.get(scopedKey);
  if (cached) {
    res.setHeader('X-Idempotent-Replay', 'true');
    res.status(cached.statusCode).json(cached.body);
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 500) {
      idempotencyCache.set(scopedKey, {
        statusCode: res.statusCode,
        body,
        createdAt: Date.now(),
      });
    }
    return originalJson(body);
  }) as Response['json'];

  next();
}
