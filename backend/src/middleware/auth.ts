import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email?: string | null;
    phone: string;
    role: string;
    organizationId: string;
  };
  organizationId?: string;
}

/**
 * Resolve tenant organization from request. Never leaks cross-tenant data.
 * - X-Organization-ID / X-Tenant header, but only if it names an existing, active org.
 * - subdomain (port stripped), only if it names an existing, active org slug.
 * - authenticated routes re-scope to user.organizationId in authenticateToken.
 * - public org-scoped routes must require a resolvable org.
 * An unresolved tenant is set to '' (not undefined) so `organizationId` filters match nothing
 * rather than being dropped by Prisma. No production 400: public + webhook + login routes
 * must not be blocked before they can resolve org from data / verified credentials.
 */
export const resolveTenant = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    let orgId: string | undefined = (req.headers['x-organization-id'] as string) || (req.headers['x-tenant'] as string);
    orgId = orgId?.trim() || undefined;

    // Trust header-provided org only if it names an existing, active organization.
    if (orgId) {
      const org = await prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, isActive: true }
      });
      if (!org || !org.isActive) {
        orgId = undefined;
      }
    }

    // Subdomain (e.g. qrouter.example.com); strip port; ignore reserved names.
    if (!orgId) {
      const hostname = (req.headers.host || '').split(':')[0];
      const subdomain = hostname.split('.')[0];
      if (subdomain && subdomain !== 'www' && subdomain !== 'localhost' && subdomain !== 'api' && subdomain !== 'app') {
        const org = await prisma.organization.findUnique({
          where: { slug: subdomain },
          select: { id: true, isActive: true }
        });
        if (org && org.isActive) {
          orgId = org.id;
        }
      }
    }

    // Fallback: first active organization (dev mode only).
    if (!orgId && process.env.NODE_ENV === 'development') {
      const defaultOrg = await prisma.organization.findFirst({
        where: { isActive: true },
        select: { id: true }
      });
      if (defaultOrg) {
        orgId = defaultOrg.id;
      }
    }

    req.organizationId = orgId ?? '';
    next();
  } catch (error) {
    console.error('Tenant resolution error:', error);
    return res.status(500).json({ error: 'Failed to resolve organization' });
  }
};

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ error: 'JWT_SECRET not configured' });
    }
    const decoded = jwt.verify(token, jwtSecret) as any;

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, phone: true, role: true, isActive: true, organizationId: true }
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid or inactive user' });
    }

    // Ensure user belongs to the resolved organization
    if (req.organizationId && req.organizationId !== user.organizationId) {
      return res.status(403).json({ error: 'User does not belong to this organization' });
    }

    // Use user's organization if none resolved yet
    if (!req.organizationId) {
      req.organizationId = user.organizationId;
    }

    req.user = {
      id: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      organizationId: user.organizationId
    };
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid token' });
  }
};

export const requireRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
};

/**
 * Scope all subsequent Prisma queries to the current organization.
 * Use this in route handlers before querying data.
 */
export const scopeToOrganization = (req: AuthRequest) => {
  return {
    organizationId: req.organizationId || req.user?.organizationId
  };
};