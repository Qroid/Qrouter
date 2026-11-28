import axios from 'axios'
import type { 
  ApiResponse, 
  Plan, 
  PaymentRequest, 
  PaymentStatusResponse, 
  ConnectionRequest,
  User,
  DashboardStats,
  Session,
  Payment,
  Invoice,
  Subscription,
  WalletResponse,
  WalletTransaction,
  UsersResponse,
  SessionsResponse,
  PaymentsResponse,
  PlanInput,
  PaginationMeta,
  BillingCycle,
  NasDevice,
  NasType,
  NetworkOverview,
  VoucherStats,
  VouchersResponse,
  VoucherGenerateInput,
  VoucherRedeemInput,
  VoucherRedeemResponse,
  BrandingConfig,
  OrganizationSettings,
  MpesaStatus
} from '../types'

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

// Create axios instances
const publicApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
})

const privateApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
})

// Add auth token to private requests
privateApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle auth errors
privateApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token')
      localStorage.removeItem('user')
      window.location.href = '/admin/login'
    }
    return Promise.reject(error)
  }
)

// Public API (Customer Portal)
export const publicAPI = {
  // Plans
  getPlans: (): Promise<ApiResponse<Plan[]>> =>
    publicApi.get('/public/plans').then(res => res.data),

  // User registration/login
  register: (data: {
    phone: string
    email?: string
    firstName?: string
    lastName?: string
  }): Promise<ApiResponse<{ user: User; token: string }>> =>
    publicApi.post('/public/register', data).then(res => res.data),

  login: (data: { phone: string }): Promise<ApiResponse<{ user: User; token: string }>> =>
    publicApi.post('/public/login', data).then(res => res.data),

  // Payments
  makePayment: (data: PaymentRequest): Promise<ApiResponse<{ checkoutRequestId: string; customerMessage: string }>> =>
    publicApi.post('/public/payment', data).then(res => res.data),

  getPaymentStatus: (checkoutRequestId: string): Promise<ApiResponse<PaymentStatusResponse>> =>
    publicApi.get(`/public/payment/status/${checkoutRequestId}`).then(res => res.data),

  // Connection
  connect: (data: ConnectionRequest): Promise<ApiResponse<{ message: string; session: any }>> =>
    publicApi.post('/public/connect', data).then(res => res.data),

  // Vouchers
  redeemVoucher: (data: VoucherRedeemInput): Promise<ApiResponse<VoucherRedeemResponse>> =>
    publicApi.post('/public/voucher/redeem', data).then(res => res.data),
}

// Private API (Admin Dashboard)
export const adminAPI = {
  // Auth
  login: (data: { username: string; password: string }): Promise<ApiResponse<{ user: User; token: string }>> =>
    privateApi.post('/auth/admin/login', data).then(res => res.data),

  getProfile: (): Promise<ApiResponse<User>> =>
    privateApi.get('/auth/me').then(res => res.data),

  updateProfile: (data: Partial<User>): Promise<ApiResponse<User>> =>
    privateApi.put('/auth/profile', data).then(res => res.data),

  // Dashboard
  getDashboardStats: (): Promise<ApiResponse<DashboardStats>> =>
    privateApi.get('/admin/dashboard').then(res => res.data),

  // Users
  getUsers: (params?: {
    page?: number
    limit?: number
    search?: string
  }): Promise<ApiResponse<UsersResponse>> =>
    privateApi.get('/admin/users', { params }).then(res => res.data),

  // Plans
  getPlans: (): Promise<ApiResponse<Plan[]>> =>
    privateApi.get('/admin/plans').then(res => res.data),

  createPlan: (data: PlanInput): Promise<ApiResponse<Plan>> =>
    privateApi.post('/admin/plans', data).then(res => res.data),

  updatePlan: (id: string, data: Partial<PlanInput>): Promise<ApiResponse<Plan>> =>
    privateApi.put(`/admin/plans/${id}`, data).then(res => res.data),

  deletePlan: (id: string): Promise<ApiResponse<{ message: string }>> =>
    privateApi.delete(`/admin/plans/${id}`).then(res => res.data),

  // Sessions
  getSessions: (params?: {
    page?: number
    limit?: number
    status?: string
  }): Promise<ApiResponse<SessionsResponse>> =>
    privateApi.get('/admin/sessions', { params }).then(res => res.data),

  terminateSession: (id: string): Promise<ApiResponse<{ message: string }>> =>
    privateApi.post(`/admin/sessions/${id}/terminate`).then(res => res.data),

  // Payments
  getPayments: (params?: {
    page?: number
    limit?: number
    status?: string
  }): Promise<ApiResponse<PaymentsResponse>> =>
    privateApi.get('/admin/payments', { params }).then(res => res.data),

  // Router
  getRouterStatus: (): Promise<ApiResponse<{ activeUsers: number; users: any[] }>> =>
    privateApi.get('/admin/router/status').then(res => res.data),

  // Billing — invoices
  getInvoices: (params?: {
    page?: number
    limit?: number
    status?: string
  }): Promise<ApiResponse<{ invoices: Invoice[]; pagination: PaginationMeta }>> =>
    privateApi.get('/billing/invoices', { params }).then(res => res.data),

  payInvoice: (id: string, data?: {
    method?: 'WALLET' | 'MPESA' | 'CASH' | 'CARD' | 'BANK_TRANSFER'
    amount?: number
    reference?: string
  }): Promise<ApiResponse<Invoice>> =>
    privateApi.post(`/billing/invoices/${id}/pay`, data ?? {}).then(res => res.data),

  // Billing — subscriptions
  getSubscriptions: (params?: {
    page?: number
    limit?: number
    status?: string
  }): Promise<ApiResponse<{ subscriptions: Subscription[]; pagination: PaginationMeta }>> =>
    privateApi.get('/billing/subscriptions', { params }).then(res => res.data),

  createSubscription: (data: {
    userId: string
    planId: string
    billingCycle?: BillingCycle
  }): Promise<ApiResponse<{ subscription: Subscription; invoice: Invoice }>> =>
    privateApi.post('/billing/subscriptions', data).then(res => res.data),

  cancelSubscription: (id: string, immediate?: boolean): Promise<ApiResponse<Subscription>> =>
    privateApi.post(`/billing/subscriptions/${id}/cancel`, { immediate }).then(res => res.data),

  // Billing — wallets
  topUpWallet: (data: {
    userId: string
    amount: number
    description?: string
  }): Promise<ApiResponse<WalletTransaction>> =>
    privateApi.post('/billing/wallets/topup', data).then(res => res.data),

  // Network — routers / NAS
  getNetworkOverview: (): Promise<ApiResponse<NetworkOverview>> =>
    privateApi.get('/network/overview').then(res => res.data),

  getNasDevices: (): Promise<ApiResponse<NasDevice[]>> =>
    privateApi.get('/network/devices').then(res => res.data),

  createNasDevice: (data: {
    name: string
    host: string
    type?: NasType
    apiPort?: number
    username?: string
    password?: string
    secret?: string
    location?: string
  }): Promise<ApiResponse<NasDevice>> =>
    privateApi.post('/network/devices', data).then(res => res.data),

  testNasDevice: (id: string): Promise<ApiResponse<{ device: string; reachable: boolean; error?: string }>> =>
    privateApi.post(`/network/devices/${id}/test`, {}).then(res => res.data),

  disconnectNasSession: (sessionId: string, dbSessionId?: string): Promise<ApiResponse<{ disconnected: boolean; message: string }>> =>
    privateApi.post(`/network/sessions/${sessionId}/disconnect`, { dbSessionId }).then(res => res.data),

  getRadiusSessions: (limit?: number): Promise<ApiResponse<any[]>> =>
    privateApi.get('/radius/sessions', { params: { limit } }).then(res => res.data),

  // Vouchers
  getVouchers: (params?: {
    page?: number
    limit?: number
    status?: string
    planId?: string
    search?: string
    batchId?: string
  }): Promise<ApiResponse<VouchersResponse>> =>
    privateApi.get('/vouchers', { params }).then(res => res.data),

  getVoucherStats: (): Promise<ApiResponse<VoucherStats>> =>
    privateApi.get('/vouchers/stats').then(res => res.data),

  createVouchers: (data: VoucherGenerateInput): Promise<ApiResponse<{ batchId: string; quantity: number; expiresAt: string }>> =>
    privateApi.post('/vouchers', data).then(res => res.data),

  deleteVoucher: (id: string): Promise<ApiResponse<{ message: string }>> =>
    privateApi.delete(`/vouchers/${id}`).then(res => res.data),

  getBranding: (): Promise<ApiResponse<BrandingConfig>> =>
    privateApi.get('/admin/branding').then(res => res.data),

  updateBranding: (data: Partial<Pick<BrandingConfig,
    'title' | 'subtitle' | 'logoUrl' | 'primaryColor' | 'termsUrl' | 'supportPhone' | 'supportEmail'
  >>): Promise<ApiResponse<BrandingConfig>> =>
    privateApi.put('/admin/branding', data).then(res => res.data),

  getOrganization: (): Promise<ApiResponse<OrganizationSettings>> =>
    privateApi.get('/admin/organization').then(res => res.data),

  updateOrganization: (data: Partial<Pick<OrganizationSettings, 'name' | 'email' | 'phone'>>): Promise<ApiResponse<OrganizationSettings>> =>
    privateApi.put('/admin/organization', data).then(res => res.data),

  getIntegrations: (): Promise<ApiResponse<{ mpesa: MpesaStatus }>> =>
    privateApi.get('/admin/integrations').then(res => res.data),
}

// User API (Authenticated customers)
export const userAPI = {
  getSessions: (): Promise<ApiResponse<Session[]>> =>
    privateApi.get('/sessions').then(res => res.data),

  getPayments: (): Promise<ApiResponse<Payment[]>> =>
    privateApi.get('/payments').then(res => res.data),

  getPayment: (id: string): Promise<ApiResponse<Payment>> =>
    privateApi.get(`/payments/${id}`).then(res => res.data),

  // Billing (self-service)
  getMyWallet: (): Promise<ApiResponse<WalletResponse>> =>
    privateApi.get('/billing/my/wallet').then(res => res.data),

  getMyInvoices: (params?: {
    page?: number
    limit?: number
    status?: string
  }): Promise<ApiResponse<{ invoices: Invoice[]; pagination: PaginationMeta }>> =>
    privateApi.get('/billing/my/invoices', { params }).then(res => res.data),
}

export default { publicAPI, adminAPI, userAPI }