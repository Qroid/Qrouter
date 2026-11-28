import express, { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
// note: customer login does not verify passwords here; see hardening backlog
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import mpesaService from '../services/mpesaService';
import sessionService from '../services/sessionService';
import smsService from '../services/smsService';
import { randomBytes } from 'crypto';
import { AuthRequest } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Brand config for the portal / admin shell (public).
// The frontend derives a full color scale from primaryColor and applies
// it as CSS variables, so operators can re-brand from Settings.
router.get('/brand', async (req: Request, res: Response) => {
  try {
    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      res.status(400).json({ success: false, error: 'Organization not found' });
      return;
    }

    const config = await prisma.captivePortalConfig.findUnique({
      where: { organizationId: orgId }
    });

    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      select: { name: true, phone: true, email: true }
    });

    res.json({
      success: true,
      data: {
        title: config?.title ?? org?.name ?? 'Qrouter',
        subtitle: config?.subtitle ?? null,
        logoUrl: config?.logoUrl ?? null,
        primaryColor: config?.primaryColor ?? '#2563eb',
        supportPhone: config?.supportPhone ?? org?.phone ?? null,
        supportEmail: config?.supportEmail ?? org?.email ?? null,
        termsUrl: config?.termsUrl ?? null
      }
    });
  } catch (error) {
    console.error('Brand config error:', error);
    res.status(500).json({ success: false, error: 'Failed to load brand config' });
  }
});

// Get all active plans (public) - scoped to organization
router.get('/plans', async (req: Request, res: Response) => {
  try {
    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const plans = await prisma.plan.findMany({
      where: {
        organizationId: orgId,
        isActive: true
      },
      orderBy: { price: 'asc' }
    });

    res.json({ success: true, data: plans });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch plans' });
  }
});

// Get plan by ID
router.get('/plans/:id', async (req: Request, res: Response) => {
  try {
    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const { id } = req.params;

    const plan = await prisma.plan.findFirst({
      where: { id, organizationId: orgId, isActive: true }
    });

    if (!plan) {
      return res.status(404).json({ success: false, error: 'Plan not found' });
    }

    res.json({ success: true, data: plan });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch plan' });
  }
});

// Redeem a voucher code — creates a session and provisions NAS access.
// The claim is atomic (updateMany guarded on isRedeemed=false) so the same
// code can never grant two sessions, even under concurrent requests.
router.post('/voucher/redeem', [
  body('code').isString().trim().notEmpty().withMessage('Voucher code required'),
  body('phone').isMobilePhone('any').withMessage('Valid phone number required')
], async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const code = String(req.body.code).trim().toUpperCase().replace(/\s+/g, '');
    const { phone } = req.body;

    const voucher = await prisma.voucher.findFirst({
      where: { code, organizationId: orgId },
      include: { plan: true }
    });

    if (!voucher) {
      return res.status(404).json({ success: false, error: 'Invalid voucher code' });
    }
    if (voucher.isRedeemed) {
      return res.status(409).json({ success: false, error: 'Voucher has already been used' });
    }
    if (new Date() > voucher.expiresAt) {
      return res.status(410).json({ success: false, error: 'Voucher has expired' });
    }
    if (!voucher.planId || !voucher.plan) {
      return res.status(400).json({ success: false, error: 'Voucher is not linked to a plan' });
    }

    // Get or create the customer within this organization (same as payment flow)
    let user = await prisma.user.findFirst({
      where: { phone, organizationId: orgId }
    });
    if (!user) {
      user = await prisma.user.create({
        data: { phone, role: 'CUSTOMER', organizationId: orgId }
      });
    }

    // Atomic claim — only one request can flip isRedeemed false → true.
    const claimed = await prisma.voucher.updateMany({
      where: { id: voucher.id, isRedeemed: false },
      data: { isRedeemed: true, redeemedAt: new Date(), userId: user.id }
    });
    if (claimed.count === 0) {
      return res.status(409).json({ success: false, error: 'Voucher has already been used' });
    }

    // Create the session (provisions access on the NAS). If this fails,
    // release the voucher so the customer is not charged for nothing.
    try {
      const sessionToken = randomBytes(24).toString('hex');
      const session = await sessionService.createSession(user.id, voucher.planId!, sessionToken, {
        organizationId: orgId
      });

      return res.json({
        success: true,
        data: {
          message: 'Voucher redeemed successfully',
          sessionToken,
          plan: voucher.plan.name,
          endTime: session.endTime
        }
      });
    } catch (sessionError) {
      console.error('Session creation after voucher redemption failed:', sessionError);
      await prisma.voucher.update({
        where: { id: voucher.id },
        data: { isRedeemed: false, redeemedAt: null, userId: null }
      });
      return res.status(500).json({ success: false, error: 'Could not activate access. Please try again.' });
    }
  } catch (error) {
    console.error('Voucher redemption error:', error);
    res.status(500).json({ success: false, error: 'Voucher redemption failed' });
  }
});

// Register new user
router.post('/register', [
  body('phone').isMobilePhone('any').withMessage('Valid phone number required'),
  body('email').optional().isEmail().withMessage('Valid email required'),
  body('firstName').optional().isLength({ min: 2 }).withMessage('First name must be at least 2 characters'),
  body('lastName').optional().isLength({ min: 2 }).withMessage('Last name must be at least 2 characters')
], async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const { phone, email, firstName, lastName } = req.body;

    // Check if user already exists within organization
    const existingUser = await prisma.user.findFirst({
      where: {
        organizationId: orgId,
        OR: [
          { phone },
          ...(email ? [{ email }] : [])
        ]
      }
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'User with this phone number or email already exists'
      });
    }

    // Create user
    const user = await prisma.user.create({
      data: {
        phone,
        email,
        firstName,
        lastName,
        role: 'CUSTOMER',
        organizationId: orgId
      }
    });

    // Generate JWT token
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET not configured');
    }
    const token = jwt.sign(
      { userId: user.id },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
    );

    // Send welcome SMS
    await smsService.sendWelcomeMessage(phone, firstName);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user.id,
          phone: user.phone,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          organizationId: user.organizationId
        },
        token
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
});

// Login user
router.post('/login', [
  body('phone').isMobilePhone('any').withMessage('Valid phone number required')
], async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const { phone } = req.body;

    const user = await prisma.user.findFirst({
      where: {
        organizationId: orgId,
        phone
      }
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, error: 'User not found or inactive' });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET not configured');
    }
    const token = jwt.sign(
      { userId: user.id },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
    );

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          phone: user.phone,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          organizationId: user.organizationId
        },
        token
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, error: 'Login failed' });
  }
});

// Initiate payment
router.post('/payment', [
  body('phone').isMobilePhone('any').withMessage('Valid phone number required'),
  body('planId').isUUID().withMessage('Valid plan ID required'),
  body('amount').isFloat({ min: 1 }).withMessage('Valid amount required')
], async (req: Request, res: Response) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const { phone, planId, amount } = req.body;

    // Get or create user within organization
    let user = await prisma.user.findFirst({
      where: { phone, organizationId: orgId }
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          phone,
          role: 'CUSTOMER',
          organizationId: orgId
        }
      });
    } else if (user.organizationId !== orgId) {
      return res.status(403).json({ success: false, error: 'User does not belong to this organization' });
    }

    // Verify plan exists and belongs to organization
    const plan = await prisma.plan.findFirst({
      where: { id: planId, organizationId: orgId }
    });

    if (!plan || !plan.isActive) {
      return res.status(404).json({ success: false, error: 'Plan not found or inactive' });
    }

    // Create payment record
    const payment = await prisma.payment.create({
      data: {
        userId: user.id,
        planId,
        amount,
        status: 'PENDING',
        organizationId: orgId,
        phone
      }
    });

    // Initiate M-Pesa STK Push
    const stkResponse = await mpesaService.initiateSTKPush({
      phone,
      amount,
      accountReference: `QROUTER-${payment.id}`,
      transactionDesc: `Payment for ${plan.name}`
    });

    // Update payment with checkout request ID
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        checkoutRequestId: stkResponse.CheckoutRequestID
      }
    });

    res.json({
      success: true,
      data: {
        checkoutRequestId: stkResponse.CheckoutRequestID,
        customerMessage: stkResponse.CustomerMessage
      }
    });
  } catch (error) {
    console.error('Payment initiation error:', error);
    res.status(500).json({ success: false, error: 'Payment initiation failed' });
  }
});

// Check payment status
router.get('/payment/status/:checkoutRequestId', async (req: Request, res: Response) => {
  try {
    const { checkoutRequestId } = req.params;
    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const payment = await prisma.payment.findUnique({
      where: { checkoutRequestId },
      include: { user: true, plan: true }
    });

    if (!payment) {
      return res.status(404).json({ success: false, error: 'Payment not found' });
    }

    if (payment.organizationId !== orgId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // If payment is completed, create session
    if (payment.status === 'COMPLETED' && payment.planId) {
      const existingSession = await prisma.session.findFirst({
        where: {
          userId: payment.userId,
          planId: payment.planId,
          status: 'ACTIVE',
          organizationId: orgId
        }
      });

      if (!existingSession) {
        const sessionToken = generateSessionToken();
        const endTime = new Date();
        const plan = await prisma.plan.findUnique({ where: { id: payment.planId } });
        if (plan) {
          endTime.setHours(endTime.getHours() + plan.duration);
        }

        await prisma.session.create({
          data: {
            userId: payment.userId,
            planId: payment.planId,
            sessionToken,
            endTime,
            status: 'ACTIVE',
            organizationId: orgId
          }
        });

        return res.json({
          success: true,
          data: {
            status: 'completed',
            sessionToken
          }
        });
      }
    }

    res.json({
      success: true,
      data: {
        status: payment.status.toLowerCase(),
        amount: payment.amount
      }
    });
  } catch (error) {
    console.error('Payment status check error:', error);
    res.status(500).json({ success: false, error: 'Failed to check payment status' });
  }
});

// Connect to internet
router.post('/connect', [
  body('sessionToken').notEmpty().withMessage('Session token required')
], async (req: Request, res: Response) => {
  try {
    const { sessionToken } = req.body;
    const orgId = (req as AuthRequest).organizationId;
    if (!orgId) {
      return res.status(400).json({ success: false, error: 'Organization context required' });
    }

    const session = await prisma.session.findUnique({
      where: { sessionToken },
      include: { user: true, plan: true }
    });

    if (!session || session.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, error: 'Invalid or expired session' });
    }

    if (session.organizationId !== orgId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Check if session has expired
    if (session.endTime && new Date() > session.endTime) {
      await prisma.session.update({
        where: { id: session.id },
        data: { status: 'EXPIRED', endTime: new Date() }
      });
      return res.status(401).json({ success: false, error: 'Session has expired' });
    }

    res.json({
      success: true,
      data: {
        message: 'Connected successfully',
        session: {
          id: session.id,
          plan: session.plan.name,
          endTime: session.endTime
        }
      }
    });
  } catch (error) {
    console.error('Connection error:', error);
    res.status(500).json({ success: false, error: 'Connection failed' });
  }
});

// M-Pesa callback
router.post('/payment/mpesa/callback', async (req: Request, res: Response) => {
  try {
    await mpesaService.handleCallback(req.body);
    res.json({ success: true });
  } catch (error) {
    console.error('Callback error:', error);
    res.status(500).json({ success: false });
  }
});

// Helper function
function generateSessionToken(): string {
  return randomBytes(24).toString('hex');
}

export default router;