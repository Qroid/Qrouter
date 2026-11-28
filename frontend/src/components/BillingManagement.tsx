import React, { useState, useEffect } from 'react'
import { Receipt, Repeat, Wallet as WalletIcon, Plus, RefreshCw } from 'lucide-react'
import { adminAPI } from '../services/api'
import { formatCurrency, formatDate } from '../utils/formatters'
import toast from 'react-hot-toast'
import type {
  Invoice,
  Subscription,
  User,
  Plan,
  BillingCycle,
  PaginationMeta
} from '../types'

type Tab = 'invoices' | 'subscriptions' | 'wallets'

const TABS: Array<{ id: Tab; label: string; icon: React.ElementType }> = [
  { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'subscriptions', label: 'Subscriptions', icon: Repeat },
  { id: 'wallets', label: 'Wallets', icon: WalletIcon }
]

const invoiceStatusClass = (status: string): string => {
  switch (status) {
    case 'PAID':
      return 'text-emerald-700'
    case 'OPEN':
      return 'text-amber-700'
    case 'OVERDUE':
      return 'text-red-700'
    default:
      return 'text-gray-500'
  }
}

const subscriptionStatusClass = (status: string): string => {
  switch (status) {
    case 'ACTIVE':
      return 'text-emerald-700'
    case 'TRIAL':
      return 'text-gray-600'
    case 'PAST_DUE':
      return 'text-red-700'
    default:
      return 'text-gray-500'
  }
}

const emptyPagination: PaginationMeta = { page: 1, limit: 10, total: 0, pages: 1 }

const BillingManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('invoices')

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [invoicePagination, setInvoicePagination] = useState<PaginationMeta>(emptyPagination)
  const [invoicePage, setInvoicePage] = useState(1)

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [subscriptionPagination, setSubscriptionPagination] = useState<PaginationMeta>(emptyPagination)

  const [users, setUsers] = useState<User[]>([])
  const [plans, setPlans] = useState<Plan[]>([])

  const [loading, setLoading] = useState(true)

  const [newSubscription, setNewSubscription] = useState({
    userId: '',
    planId: '',
    billingCycle: 'MONTHLY' as BillingCycle
  })

  const [topUp, setTopUp] = useState({ userId: '', amount: '', description: '' })

  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetchInvoices()
    fetchSubscriptions()
    fetchOptions()
  }, [])

  useEffect(() => {
    fetchInvoices()
  }, [invoicePage])

  const fetchInvoices = async () => {
    try {
      setLoading(true)
      const response = await adminAPI.getInvoices({ page: invoicePage, limit: 10 })
      if (response.success && response.data) {
        setInvoices(response.data.invoices)
        setInvoicePagination(response.data.pagination)
      }
    } catch (error) {
      toast.error('Failed to load invoices')
    } finally {
      setLoading(false)
    }
  }

  const fetchSubscriptions = async () => {
    try {
      const response = await adminAPI.getSubscriptions({ page: 1, limit: 10 })
      if (response.success && response.data) {
        setSubscriptions(response.data.subscriptions)
        setSubscriptionPagination(response.data.pagination)
      }
    } catch (error) {
      toast.error('Failed to load subscriptions')
    }
  }

  const fetchOptions = async () => {
    try {
      const [usersResponse, plansResponse] = await Promise.all([
        adminAPI.getUsers({ limit: 100 }),
        adminAPI.getPlans()
      ])

      if (usersResponse.success && usersResponse.data) {
        setUsers(usersResponse.data.users)
      }
      if (plansResponse.success && plansResponse.data) {
        setPlans(plansResponse.data)
      }
    } catch (error) {
      toast.error('Failed to load customers and plans')
    }
  }

  const handlePayInvoice = async (invoice: Invoice) => {
    try {
      const response = await adminAPI.payInvoice(invoice.id, { method: 'CASH' })
      if (response.success) {
        toast.success(`Invoice ${invoice.number} settled`)
        fetchInvoices()
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to settle invoice')
    }
  }

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!newSubscription.userId || !newSubscription.planId) {
      toast.error('Select a customer and a plan')
      return
    }

    try {
      setSubmitting(true)
      const response = await adminAPI.createSubscription(newSubscription)
      if (response.success) {
        toast.success('Subscription created and invoice opened')
        setNewSubscription({ userId: '', planId: '', billingCycle: 'MONTHLY' })
        fetchSubscriptions()
        fetchInvoices()
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to create subscription')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancelSubscription = async (subscription: Subscription) => {
    if (!confirm(`Cancel subscription for ${subscription.user?.phone ?? subscription.userId}?`)) {
      return
    }

    try {
      await adminAPI.cancelSubscription(subscription.id, true)
      toast.success('Subscription cancelled')
      fetchSubscriptions()
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to cancel subscription')
    }
  }

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault()

    const amount = parseFloat(topUp.amount)
    if (!topUp.userId || !amount || amount <= 0) {
      toast.error('Select a customer and enter an amount')
      return
    }

    try {
      setSubmitting(true)
      const response = await adminAPI.topUpWallet({
        userId: topUp.userId,
        amount,
        description: topUp.description || undefined
      })

      if (response.success && response.data) {
        toast.success(`Wallet credited — balance ${formatCurrency(response.data.balanceAfter)}`)
        setTopUp({ userId: '', amount: '', description: '' })
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to top up wallet')
    } finally {
      setSubmitting(false)
    }
  }

  const customerLabel = (user?: Pick<User, 'id' | 'phone' | 'firstName' | 'lastName'>) => {
    if (!user) return '—'
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ')
    return name ? `${name} (${user.phone})` : user.phone
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2">
        <div>
          <h1 className="page-title">
            Billing
          </h1>
          <p className="page-sub">Invoices, recurring subscriptions and customer wallets</p>
        </div>
        <button
          onClick={() => {
            fetchInvoices()
            fetchSubscriptions()
          }}
          className="btn-secondary"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="card p-2 flex gap-2">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors ${
                isActive
                  ? 'bg-brand-600 text-white'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <tab.icon className="w-4 h-4 mr-2" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Invoices */}
      {activeTab === 'invoices' && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900">Invoices</h2>
            <span className="text-sm text-gray-500">{invoicePagination.total} total</span>
          </div>

          {loading && invoices.length === 0 ? (
            <div className="p-8 text-center text-gray-500">Loading invoices…</div>
          ) : invoices.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No invoices yet. Create a subscription to open the first one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Total</th>
                    <th>Paid</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="font-medium text-gray-900">{invoice.number}</td>
                      <td>{customerLabel(invoice.user)}</td>
                      <td>{formatCurrency(invoice.total)}</td>
                      <td>{formatCurrency(invoice.amountPaid)}</td>
                      <td>{formatDate(invoice.dueAt)}</td>
                      <td>
                        <span className={`text-sm font-medium ${invoiceStatusClass(invoice.status)}`}>
                          {invoice.status}
                        </span>
                      </td>
                      <td className="text-right">
                        {invoice.status !== 'PAID' && (
                          <button
                            onClick={() => handlePayInvoice(invoice)}
                            className="btn btn-sm bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            Mark paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {invoicePagination.pages > 1 && (
            <div className="px-6 py-4 flex items-center justify-between border-t border-gray-100">
              <button
                onClick={() => setInvoicePage((page) => Math.max(1, page - 1))}
                disabled={invoicePage <= 1}
                className="btn-secondary"
              >
                Previous
              </button>
              <span className="text-sm text-gray-500">
                Page {invoicePagination.page} of {invoicePagination.pages}
              </span>
              <button
                onClick={() => setInvoicePage((page) => Math.min(invoicePagination.pages, page + 1))}
                disabled={invoicePage >= invoicePagination.pages}
                className="btn-secondary"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subscriptions */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-6">
          <div className="card p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <Plus className="w-4 h-4 mr-2 text-brand-600" />
              New subscription
            </h2>

            <form onSubmit={handleCreateSubscription} className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <select
                value={newSubscription.userId}
                onChange={(e) => setNewSubscription({ ...newSubscription, userId: e.target.value })}
                className="select"
              >
                <option value="">Select customer…</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {customerLabel(user)}
                  </option>
                ))}
              </select>

              <select
                value={newSubscription.planId}
                onChange={(e) => setNewSubscription({ ...newSubscription, planId: e.target.value })}
                className="select"
              >
                <option value="">Select plan…</option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} — {formatCurrency(plan.price)}
                  </option>
                ))}
              </select>

              <select
                value={newSubscription.billingCycle}
                onChange={(e) =>
                  setNewSubscription({ ...newSubscription, billingCycle: e.target.value as BillingCycle })
                }
                className="select"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </select>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary"
              >
                Create
              </button>
            </form>
          </div>

          <div className="card overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Active subscriptions</h2>
              <span className="text-sm text-gray-500">{subscriptionPagination.total} total</span>
            </div>

            {subscriptions.length === 0 ? (
              <div className="p-8 text-center text-gray-500">No subscriptions yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Plan</th>
                      <th>Cycle</th>
                      <th>Period ends</th>
                      <th>Status</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((subscription) => (
                      <tr key={subscription.id}>
                        <td>{customerLabel(subscription.user)}</td>
                        <td>
                          {subscription.plan?.name ?? '—'}
                          {subscription.plan && (
                            <span className="text-gray-500"> · {formatCurrency(subscription.plan.price)}</span>
                          )}
                        </td>
                        <td className="capitalize">
                          {subscription.billingCycle.toLowerCase()}
                        </td>
                        <td>{formatDate(subscription.currentPeriodEnd)}</td>
                        <td>
                          <span className={`text-sm font-medium ${subscriptionStatusClass(subscription.status)}`}>
                            {subscription.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="text-right">
                          {subscription.status !== 'CANCELLED' && (
                            <button
                              onClick={() => handleCancelSubscription(subscription)}
                              className="btn btn-sm bg-red-50 text-red-600 hover:bg-red-100"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Wallets */}
      {activeTab === 'wallets' && (
        <div className="card p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-1 flex items-center">
            <WalletIcon className="w-4 h-4 mr-2 text-brand-600" />
            Top up a customer wallet
          </h2>
          <p className="text-sm text-gray-500 mb-6">
            Credits are applied immediately and can be spent on renewals and invoices.
          </p>

          <form onSubmit={handleTopUp} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <select
              value={topUp.userId}
              onChange={(e) => setTopUp({ ...topUp, userId: e.target.value })}
              className="select"
            >
              <option value="">Select customer…</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {customerLabel(user)}
                </option>
              ))}
            </select>

            <input
              type="number"
              min="1"
              step="0.01"
              value={topUp.amount}
              onChange={(e) => setTopUp({ ...topUp, amount: e.target.value })}
              placeholder="Amount (KES)"
              className="input"
            />

            <input
              type="text"
              value={topUp.description}
              onChange={(e) => setTopUp({ ...topUp, description: e.target.value })}
              placeholder="Description (optional)"
              className="input"
            />

            <button
              type="submit"
              disabled={submitting}
              className="btn bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Credit wallet
            </button>
          </form>
        </div>
      )}
    </div>
  )
}

export default BillingManagement
