import React, { useState, useEffect } from 'react'
import { formatCurrency } from '../utils/formatters'
import { adminAPI } from '../services/api'
import { useNavigate } from 'react-router-dom'
import type { DashboardStats, Payment } from '../types'

interface DashboardOverviewProps {
  stats: DashboardStats | null
  onRefresh?: () => void
}

const DashboardOverview: React.FC<DashboardOverviewProps> = ({ stats, onRefresh }) => {
  const navigate = useNavigate()
  const [recentPayments, setRecentPayments] = useState<Payment[]>([])
  const [paymentsLoading, setPaymentsLoading] = useState(true)
  const [paymentsError, setPaymentsError] = useState<string | null>(null)

  const fetchRecentPayments = async () => {
    try {
      setPaymentsLoading(true)
      setPaymentsError(null)
      const response = await adminAPI.getPayments({ page: 1, limit: 5 })
      if (response.success && response.data) {
        setRecentPayments(response.data.payments)
      } else {
        setPaymentsError('Could not load recent payments')
      }
    } catch {
      setPaymentsError('Could not load recent payments')
    } finally {
      setPaymentsLoading(false)
    }
  }

  useEffect(() => {
    fetchRecentPayments()
  }, [])

  if (!stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="card p-5 animate-pulse" aria-hidden="true">
              <div className="h-4 bg-gray-200 rounded w-1/2 mb-3"></div>
              <div className="h-7 bg-gray-200 rounded w-3/4"></div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const statCards = [
    {
      title: 'Total Users',
      value: stats.totalUsers.toLocaleString(),
      sub: `${stats.activeUsers.toLocaleString()} active`,
    },
    {
      title: 'Total Revenue',
      value: formatCurrency(stats.totalRevenue),
      sub: 'All completed payments',
    },
    {
      title: 'Active Sessions',
      value: stats.activeSessions.toLocaleString(),
      sub: `${stats.totalSessions.toLocaleString()} all-time`,
    },
    {
      title: "Today's Revenue",
      value: formatCurrency(stats.todayRevenue),
      sub: 'Completed today',
    },
  ]

  const quickActions = [
    { label: 'Manage users', path: '/admin/users' },
    { label: 'Create a plan', path: '/admin/plans' },
    { label: 'View active sessions', path: '/admin/sessions' },
  ]

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="mb-2">
        <h1 className="page-title">Dashboard Overview</h1>
        <p className="page-sub">Monitor your WiFi billing system</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat) => (
          <div key={stat.title} className="card p-5">
            <p className="stat-label mb-1">{stat.title}</p>
            <p className="stat-value">{stat.value}</p>
            <p className="text-xs text-gray-500 mt-1">{stat.sub}</p>
          </div>
        ))}
      </div>

      {/* Quick Actions + Recent Payments */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card p-6">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Quick Actions</h3>
          <div className="space-y-2">
            {quickActions.map((action) => (
              <button
                key={action.path}
                onClick={() => navigate(action.path)}
                className="w-full text-left px-4 py-3 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-gray-900">Recent Payments</h3>
            <button onClick={() => navigate('/admin/payments')} className="btn-ghost btn-sm">
              View all
            </button>
          </div>

          {paymentsLoading ? (
            <div className="space-y-3" aria-hidden="true">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 bg-gray-100 rounded animate-pulse"></div>
              ))}
            </div>
          ) : paymentsError ? (
            <div className="text-sm">
              <p className="text-gray-600 mb-3">{paymentsError}</p>
              <button onClick={fetchRecentPayments} className="btn-secondary btn-sm">
                Retry
              </button>
            </div>
          ) : recentPayments.length === 0 ? (
            <p className="text-sm text-gray-500">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {recentPayments.map((payment) => (
                <li key={payment.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {payment.user?.firstName
                        ? `${payment.user.firstName}${payment.user.lastName ? ` ${payment.user.lastName}` : ''}`
                        : payment.phone || payment.mpesaReceiptNumber || 'Customer'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {payment.plan?.name || 'Payment'} · {new Date(payment.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-medium text-gray-900">{formatCurrency(payment.amount)}</p>
                    <p className="text-xs text-gray-500">{payment.status.toLowerCase()}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {onRefresh && (
        <div className="flex justify-end">
          <button onClick={onRefresh} className="btn-secondary btn-sm">
            Refresh data
          </button>
        </div>
      )}
    </div>
  )
}

export default DashboardOverview
