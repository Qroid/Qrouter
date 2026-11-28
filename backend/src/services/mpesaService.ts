import axios from 'axios';
import { randomBytes } from 'crypto';
import { PrismaClient } from '@prisma/client';
import sessionService from './sessionService';

const prisma = new PrismaClient();

interface STKPushRequest {
  phone: string;
  amount: number;
  accountReference: string;
  transactionDesc: string;
}

interface STKPushResponse {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
  ResponseDescription: string;
  CustomerMessage: string;
}

class MpesaService {
  private baseURL: string;
  private consumerKey: string;
  private consumerSecret: string;
  private shortcode: string;
  private passkey: string;
  private callbackURL: string;

  constructor() {
    this.baseURL = process.env.MPESA_ENVIRONMENT === 'production' 
      ? 'https://api.safaricom.co.ke' 
      : 'https://sandbox.safaricom.co.ke';
    this.consumerKey = process.env.MPESA_CONSUMER_KEY!;
    this.consumerSecret = process.env.MPESA_CONSUMER_SECRET!;
    this.shortcode = process.env.MPESA_SHORTCODE!;
    this.passkey = process.env.MPESA_PASSKEY!;
    this.callbackURL = process.env.MPESA_CALLBACK_URL!;
  }

  private async getAccessToken(): Promise<string> {
    // Mock access token for development
    if (process.env.NODE_ENV === 'development') {
      return 'mock_access_token_' + Date.now();
    }
    
    const auth = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString('base64');
    
    try {
      const response = await axios.get(`${this.baseURL}/oauth/v1/generate?grant_type=client_credentials`, {
        headers: {
          'Authorization': `Basic ${auth}`
        }
      });
      
      return response.data.access_token;
    } catch (error) {
      throw new Error('Failed to get M-Pesa access token');
    }
  }

  private generatePassword(): string {
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, -3);
    const password = Buffer.from(`${this.shortcode}${this.passkey}${timestamp}`).toString('base64');
    return password;
  }

  private getTimestamp(): string {
    return new Date().toISOString().replace(/[^0-9]/g, '').slice(0, -3);
  }

  private formatPhoneNumber(phone: string): string {
    // Remove any non-digit characters
    phone = phone.replace(/\D/g, '');
    
    // Handle Kenyan phone numbers
    if (phone.startsWith('0')) {
      phone = '254' + phone.slice(1);
    } else if (phone.startsWith('+254')) {
      phone = phone.slice(1);
    } else if (!phone.startsWith('254')) {
      phone = '254' + phone;
    }
    
    return phone;
  }

  async initiateSTKPush(request: STKPushRequest): Promise<STKPushResponse> {
    // Mock STK Push for development
    if (process.env.NODE_ENV === 'development') {
      const mockResponse: STKPushResponse = {
        MerchantRequestID: 'mock_merchant_' + Date.now(),
        CheckoutRequestID: 'mock_checkout_' + Date.now(),
        ResponseCode: '0',
        ResponseDescription: 'Success. Request accepted for processing',
        CustomerMessage: 'Success. Request accepted for processing'
      };
      
      // Simulate payment completion after 10 seconds
      setTimeout(async () => {
        await this.simulatePaymentCallback(mockResponse.CheckoutRequestID, true);
      }, 10000);
      
      return mockResponse;
    }
    
    const accessToken = await this.getAccessToken();
    const timestamp = this.getTimestamp();
    const password = this.generatePassword();
    const phone = this.formatPhoneNumber(request.phone);

    const payload = {
      BusinessShortCode: this.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.round(request.amount),
      PartyA: phone,
      PartyB: this.shortcode,
      PhoneNumber: phone,
      CallBackURL: this.callbackURL,
      AccountReference: request.accountReference,
      TransactionDesc: request.transactionDesc
    };

    try {
      const response = await axios.post(
        `${this.baseURL}/mpesa/stkpush/v1/processrequest`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error: any) {
      console.error('STK Push Error:', error.response?.data || error.message);
      throw new Error('Failed to initiate M-Pesa payment');
    }
  }

  async querySTKPushStatus(checkoutRequestId: string): Promise<any> {
    const accessToken = await this.getAccessToken();
    const timestamp = this.getTimestamp();
    const password = this.generatePassword();

    const payload = {
      BusinessShortCode: this.shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId
    };

    try {
      const response = await axios.post(
        `${this.baseURL}/mpesa/stkpushquery/v1/query`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error: any) {
      console.error('STK Query Error:', error.response?.data || error.message);
      throw new Error('Failed to query payment status');
    }
  }

  async handleCallback(callbackData: any): Promise<void> {
    try {
      const stkCallback = callbackData?.Body?.stkCallback;
      if (!stkCallback || typeof stkCallback.CheckoutRequestID !== 'string') {
        console.error('Malformed M-Pesa callback: missing CheckoutRequestID');
        return;
      }
      const { CheckoutRequestID, ResultCode } = stkCallback;

      // Extract metadata (not blindly trusted; see security notes below).
      let mpesaReceiptNumber: string | null = null;
      let amount: number | null = null;
      if (ResultCode === 0 && Array.isArray(stkCallback.CallbackMetadata?.Item)) {
        for (const item of stkCallback.CallbackMetadata.Item) {
          if (item?.Name === 'MpesaReceiptNumber') mpesaReceiptNumber = item.Value ?? null;
          else if (item?.Name === 'Amount') amount = item.Value != null ? Number(item.Value) : null;
        }
      }

      const payment = await prisma.payment.findUnique({
        where: { checkoutRequestId: CheckoutRequestID },
        include: { plan: true }
      });
      if (!payment) {
        console.error(`M-Pesa callback for unknown checkoutRequestId: ${CheckoutRequestID}`);
        return;
      }

      // Replay / already-processed: don't re-set status or create a duplicate session.
      if (payment.status === 'COMPLETED') return;

      if (ResultCode !== 0) {
        await prisma.payment.updateMany({
          where: { checkoutRequestId: CheckoutRequestID, status: 'PENDING' },
          data: { status: 'FAILED' }
        });
        return;
      }

      // Reported amount should match what we asked to charge. NOTE: callback is unauthenticated;
      // a forged callback can still send a matching amount. Re-verify with Safaricom
      // querySTKPushStatus (or callback auth) in production. See hardening backlog.
      const amountOk = amount != null && Number.isFinite(amount) && Math.abs(amount - payment.amount) < 0.01;

      // Atomic claim: only one callback transitions PENDING -> COMPLETED/FAILED.
      const claimed = await prisma.payment.updateMany({
        where: { checkoutRequestId: CheckoutRequestID, status: 'PENDING' },
        data: { status: amountOk ? 'COMPLETED' : 'FAILED', mpesaReceiptNumber }
      });

      if (!amountOk) {
        console.error(`M-Pesa amount mismatch for ${CheckoutRequestID}: got ${amount}, expected ${payment.amount}`);
        return;
      }
      // Only proceed if we won the race, paid, and have a plan. No duplicate session.
      if (claimed.count !== 1 || !payment.planId || !payment.plan) return;

      try {
        const sessionToken = this.generateSessionToken();
        // provision access via sessionService (NAS); note grantAccess failure handling is a known gap
        await sessionService.createSession(payment.userId, payment.planId, sessionToken, {
          organizationId: payment.organizationId
        });
      } catch (error) {
        console.error('Session creation after M-Pesa payment failed:', error);
      }
    } catch (error) {
      console.error('Callback handling error:', error);
    }
  }

  private generateSessionToken(): string {
    return randomBytes(24).toString('hex');
  }
  
  // Mock payment callback simulation for development
  private async simulatePaymentCallback(checkoutRequestId: string, success: boolean = true): Promise<void> {
    if (process.env.NODE_ENV !== 'development') return;
    
    try {
      const mockCallbackData = {
        Body: {
          stkCallback: {
            CheckoutRequestID: checkoutRequestId,
            ResultCode: success ? 0 : 1,
            ResultDesc: success ? 'The service request is processed successfully.' : 'Payment failed',
            CallbackMetadata: success ? {
              Item: [
                { Name: 'Amount', Value: 100 },
                { Name: 'MpesaReceiptNumber', Value: 'MOCK' + Date.now() },
                { Name: 'PhoneNumber', Value: '254700000000' }
              ]
            } : null
          }
        }
      };
      
      await this.handleCallback(mockCallbackData);
      console.log(`🎭 Mock payment ${success ? 'completed' : 'failed'} for checkout: ${checkoutRequestId}`);
    } catch (error) {
      console.error('Mock callback error:', error);
    }
  }
}

export default new MpesaService();
