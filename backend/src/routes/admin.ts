import express, { Response } from 'express';
import { Prisma, PrismaClient } from '@prisma/client';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';
import { body, validationResult } from 'express-validator';
import sessionService from '../services/sessionService';
import nasService from '../services/nas';
import auditService from '../services/auditService';

const router = express.Router();
const prisma = new PrismaClient();

// Apply authentication to all admin routes
router.use(authenticateToken);
router.use(requireRole(['ADMIN', 'SUPER_ADMIN']));

// Dashboard stats
router.get('/dashboard', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setHours(0, 0, 0, 0);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);

    const [
      totalUsers,
      activeUsers,
      totalRevenue,
      todayRevenue,
      activeSessions,
      totalSessions,
      payments30d,
      sessionsByPlan,
      plans
    ] = await Promise.all([
      prisma.user.count({ where: { organizationId: orgId, role: 'CUSTOMER' } }),
      prisma.user.count({ where: { organizationId: orgId, role: 'CUSTOMER', isActive: true } }),
      prisma.payment.aggregate({
        where: { organizationId: orgId, status: 'COMPLETED' },
        _sum: { amount: true }
      }),
      prisma.payment.aggregate({
        where: {
          organizationId: orgId,
          status: 'COMPLETED',
          createdAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0))
          }
        },
        _sum: { amount: true }
      }),
      prisma.session.count({ where: { organizationId: orgId, status: 'ACTIVE' } }),
      prisma.session.count({ where: { organizationId: orgId } }),
      prisma.payment.findMany({
        where: { organizationId: orgId, createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true, amount: true, status: true }
      }),
      prisma.session.groupBy({
        by: ['planId'],
        where: { organizationId: orgId },
        _count: { _all: true }
      }),
      prisma.plan.findMany({
        where: { organizationId: orgId },
        select: { id: true, name: true },
        orderBy: { createdAt: 'asc' }
      })
    ]);

    // 30-day revenue trend: local calendar days, zero-filled so the chart
    // axis is complete. attempted = every payment, collected = COMPLETED only.
    const dayKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const buckets = new Map<string, { collected: number; attempted: number }>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(thirtyDaysAgo);
      d.setDate(thirtyDaysAgo.getDate() + i);
      buckets.set(dayKey(d), { collected: 0, attempted: 0 });
    }
    for (const p of payments30d) {
      const bucket = buckets.get(dayKey(p.createdAt));
      if (!bucket) continue;
      bucket.attempted += p.amount;
      if (p.status === 'COMPLETED') bucket.collected += p.amount;
    }
    const revenueTrend = Array.from(buckets, ([date, v]) => ({ date, ...v }));

    // Sessions by plan: distribution across plans that exist today.
    const countByPlan = new Map(sessionsByPlan.map(r => [r.planId, r._count._all]));
    const matchedTotal = plans.reduce((sum, p) => sum + (countByPlan.get(p.id) || 0), 0);
    const planDistribution = plans
      .map(p => {
        const count = countByPlan.get(p.id) || 0;
        return {
          planId: p.id,
          name: p.name,
          count,
          percent: matchedTotal > 0 ? Math.round((count / matchedTotal) * 100) : 0
        };
      })
      .sort((a, b) => b.count - a.count);

    res.json({
      success: true,
      data: {
        totalUsers,
        activeUsers,
        totalRevenue: totalRevenue._sum.amount || 0,
        todayRevenue: todayRevenue._sum.amount || 0,
        activeSessions,
        totalSessions,
        revenueTrend,
        planDistribution
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to get dashboard stats' });
  }
});

// Get all users (scoped to organization)
router.get('/users', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { page = 1, limit = 20, search } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where = search
      ? {
          organizationId: orgId,
          OR: [
            { phone: { contains: search as string } },
            { email: { contains: search as string } },
            { firstName: { contains: search as string } },
            { lastName: { contains: search as string } }
          ]
        }
      : { organizationId: orgId };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        // never return secrets (e.g. password) in admin user lists
        select: {
          id: true,
          organizationId: true,
          username: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          sessions: {
            where: { status: 'ACTIVE', organizationId: orgId },
            take: 1
          },
          _count: {
            select: {
              sessions: { where: { organizationId: orgId } },
              payments: { where: { organizationId: orgId } }
            }
          }
        }
      }),
      prisma.user.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        users,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to get users' });
  }
});

// Get all plans (scoped to organization)
router.get('/plans', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;

    const plans = await prisma.plan.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            sessions: { where: { organizationId: orgId } },
            payments: { where: { organizationId: orgId } }
          }
        }
      }
    });

    res.json({ success: true, data: plans });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to get plans' });
  }
});

// Create plan
router.post('/plans', [
  body('name').notEmpty().withMessage('Plan name required'),
  body('price').isFloat({ min: 0 }).withMessage('Valid price required'),
  body('duration').isInt({ min: 1 }).withMessage('Valid duration required'),
  body('dataLimit').notEmpty().withMessage('Data limit required'),
  body('speedLimit').notEmpty().withMessage('Speed limit required')
], async (req: AuthRequest, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const orgId = req.organizationId!;
    const {
      name,
      description,
      price,
      duration,
      dataLimit,
      speedLimit,
      isRecurring,
      setupFee,
      taxIncluded
    } = req.body;

    const plan = await prisma.plan.create({
      data: {
        name,
        description,
        price,
        duration,
        dataLimit,
        speedLimit,
        isRecurring: isRecurring ?? false,
        setupFee: setupFee ?? 0,
        taxIncluded: taxIncluded ?? true,
        organizationId: orgId
      }
    });

    await auditService.recordFromRequest(req, 'plan.create', 'Plan', plan.id, {
      name: plan.name,
      price: plan.price,
      duration: plan.duration,
      dataLimit: plan.dataLimit,
      speedLimit: plan.speedLimit
    });

    res.status(201).json({ success: true, data: plan });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to create plan' });
  }
});

// Update plan
router.put('/plans/:id', [
  body('name').optional().notEmpty(),
  body('price').optional().isFloat({ min: 0 }),
  body('duration').optional().isInt({ min: 1 })
], async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { id } = req.params;
    // Whitelist updatable fields. Never accept organizationId/id or arbitrary keys (no mass assignment).
    const b: Record<string, unknown> = req.body ?? {};
    const updates: Prisma.PlanUpdateInput = {};
    if (b.name !== undefined) updates.name = String(b.name);
    if (b.price !== undefined) updates.price = Number(b.price);
    if (b.duration !== undefined) updates.duration = Number(b.duration);
    if (b.description !== undefined) updates.description = b.description === null ? null : String(b.description);
    if (b.dataLimit !== undefined) updates.dataLimit = String(b.dataLimit);
    if (b.speedLimit !== undefined) updates.speedLimit = String(b.speedLimit);
    if (b.isRecurring !== undefined) updates.isRecurring = b.isRecurring === true || b.isRecurring === 'true';
    if (b.isActive !== undefined) updates.isActive = b.isActive === true || b.isActive === 'true';
    if (b.setupFee !== undefined) updates.setupFee = Number(b.setupFee);
    if (b.taxIncluded !== undefined) updates.taxIncluded = b.taxIncluded === true || b.taxIncluded === 'true';

    // Verify plan belongs to organization
    const existing = await prisma.plan.findFirst({
      where: { id, organizationId: orgId }
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Plan not found' });
    }

    const plan = await prisma.plan.update({
      where: { id },
      data: updates
    });

    await auditService.recordFromRequest(req, 'plan.update', 'Plan', id, {
      fields: Object.keys(updates)
    });

    res.json({ success: true, data: plan });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to update plan' });
  }
});

// Delete plan
router.delete('/plans/:id', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { id } = req.params;

    const existing = await prisma.plan.findFirst({
      where: { id, organizationId: orgId }
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Plan not found' });
    }

    await prisma.plan.update({
      where: { id },
      data: { isActive: false }
    });

    await auditService.recordFromRequest(req, 'plan.deactivate', 'Plan', id, {
      name: existing.name
    });

    res.json({ success: true, message: 'Plan deactivated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to delete plan' });
  }
});

// Get all sessions (scoped to organization)
router.get('/sessions', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { page = 1, limit = 20, status } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: any = { organizationId: orgId };
    if (status) where.status = status as any;

    const [sessions, total] = await Promise.all([
      prisma.session.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { startTime: 'desc' },
        include: {
          user: {
            select: {
              phone: true,
              firstName: true,
              lastName: true
            }
          },
          plan: {
            select: {
              name: true,
              price: true
            }
          }
        }
      }),
      prisma.session.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        sessions,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to get sessions' });
  }
});

// Terminate session
router.post('/sessions/:id/terminate', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { id } = req.params;

    // Verify session belongs to organization
    const session = await prisma.session.findFirst({
      where: { id, organizationId: orgId }
    });
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    await sessionService.terminateSession(id);

    await auditService.recordFromRequest(req, 'session.terminate', 'Session', id, {
      userId: (session as { userId?: string }).userId
    });

    res.json({ success: true, message: 'Session terminated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to terminate session' });
  }
});

// Get payments (scoped to organization)
router.get('/payments', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { page = 1, limit = 20, status } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: any = { organizationId: orgId };
    if (status) where.status = status as any;

    const [payments, total, statusCounts, completedRevenue] = await Promise.all([
      prisma.payment.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              phone: true,
              firstName: true,
              lastName: true
            }
          },
          plan: {
            select: {
              name: true
            }
          }
        }
      }),
      prisma.payment.count({ where }),
      // Org-wide counts (not affected by the status filter) for the stat cards
      prisma.payment.groupBy({
        by: ['status'],
        where: { organizationId: orgId },
        _count: { _all: true }
      }),
      prisma.payment.aggregate({
        where: { organizationId: orgId, status: 'COMPLETED' },
        _sum: { amount: true }
      })
    ]);

    const counts: Record<string, number> = {};
    let totalCount = 0;
    for (const row of statusCounts) {
      counts[row.status] = row._count._all;
      totalCount += row._count._all;
    }

    res.json({
      success: true,
      data: {
        payments,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        },
        summary: {
          total: totalCount,
          completed: counts.COMPLETED || 0,
          pending: counts.PENDING || 0,
          failed: counts.FAILED || 0,
          cancelled: counts.CANCELLED || 0,
          completedRevenue: completedRevenue._sum.amount || 0
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to get payments' });
  }
});

// Get router status
router.get('/router/status', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;

    const activeUsers = await nasService.listActiveSessions(orgId);

    res.json({
      success: true,
      data: {
        activeUsers: activeUsers.length,
        users: activeUsers
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to get router status' });
  }
});

// ── Branding (portal + admin shell appearance) ──────────────

router.get('/branding', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const config = await prisma.captivePortalConfig.findUnique({
      where: { organizationId: orgId }
    });
    if (!config) {
      res.status(404).json({ success: false, error: 'Branding not configured' });
      return;
    }
    res.json({ success: true, data: config });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to load branding' });
  }
});

router.put('/branding', async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.organizationId!;
    const { title, subtitle, logoUrl, primaryColor, termsUrl, supportPhone, supportEmail } = req.body;

    if (primaryColor !== undefined && !/^#[0-9a-fA-F]{6}$/.test(String(primaryColor))) {
      res.status(400).json({ success: false, error: 'primaryColor must be a #rrggbb hex color' });
      return;
    }
    if (title !== undefined && !String(title).trim()) {
      res.status(400).json({ success: false, error: 'title cannot be empty' });
      return;
    }

    const data: Record<string, string | null> = {};
    if (title !== undefined) data.title = String(title).trim().slice(0, 120);
    if (subtitle !== undefined) data.subtitle = subtitle ? String(subtitle).trim().slice(0, 200) : null;
    if (logoUrl !== undefined) data.logoUrl = logoUrl ? String(logoUrl).trim().slice(0, 500) : null;
    if (primaryColor !== undefined) data.primaryColor = String(primaryColor).toLowerCase();
    if (termsUrl !== undefined) data.termsUrl = termsUrl ? String(termsUrl).trim().slice(0, 500) : null;
    if (supportPhone !== undefined) data.supportPhone = supportPhone ? String(supportPhone).trim().slice(0, 40) : null;
    if (supportEmail !== undefined) data.supportEmail = supportEmail ? String(supportEmail).trim().slice(0, 120) : null;

    const config = await prisma.captivePortalConfig.upsert({
      where: { organizationId: orgId },
      update: data,
      create: { organizationId: orgId, ...data }
    });

    await auditService.recordFromRequest(req, 'branding.update', 'CaptivePortalConfig', config.id, data);
    res.json({ success: true, data: config });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to save branding' });
  }
});

// ── Organization settings (portal brand fallback: name/support) ──

router.get('/organization', async (req: AuthRequest, res: Response) => {
  try {
    const org = await prisma.organization.findUnique({
      where: { id: req.organizationId! },
      select: { id: true, name: true, email: true, phone: true, timezone: true }
    });
    if (!org) {
      res.status(404).json({ success: false, error: 'Organization not found' });
      return;
    }
    res.json({ success: true, data: org });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to load organization settings' });
  }
});

router.put('/organization', [
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('email').optional().trim().isEmail().isLength({ max: 120 }),
  body('phone').optional().trim().isLength({ max: 40 })
], async (req: AuthRequest, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const orgId = req.organizationId!;
    const { name, email, phone } = req.body;

    const data: Record<string, string | null> = {};
    if (name !== undefined) data.name = String(name).trim();
    if (email !== undefined) data.email = email ? String(email).trim() : null;
    if (phone !== undefined) data.phone = phone ? String(phone).trim() : null;

    if (Object.keys(data).length === 0) {
      res.status(400).json({ success: false, error: 'No fields to update' });
      return;
    }

    const org = await prisma.organization.update({ where: { id: orgId }, data });

    await auditService.recordFromRequest(req, 'organization.update', 'Organization', org.id, data);
    res.json({
      success: true,
      data: { id: org.id, name: org.name, email: org.email, phone: org.phone, timezone: org.timezone }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to save organization settings' });
  }
});

// ── Integration status (read-only; secrets never leave the server) ──

router.get('/integrations', async (_req: AuthRequest, res: Response) => {
  try {
    const isSet = (v?: string) => Boolean(v && v.trim());
    res.json({
      success: true,
      data: {
        mpesa: {
          environment: process.env.MPESA_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
          shortcode: process.env.MPESA_SHORTCODE || null,
          callbackUrl: process.env.MPESA_CALLBACK_URL || null,
          credentialsConfigured:
            isSet(process.env.MPESA_CONSUMER_KEY) && isSet(process.env.MPESA_CONSUMER_SECRET),
          passkeyConfigured: isSet(process.env.MPESA_PASSKEY)
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to load integration status' });
  }
});

export default router;