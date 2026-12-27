import React, { useState, useEffect } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatCurrency, formatRelativeTime } from '../utils/formatters'
import { adminAPI } from '../services/api'
import type { DashboardStats, NasDevice, Payment, RevenueTrendPoint } from '../types'

interface DashboardOverviewProps {
  stats: DashboardStats | null
  onRefresh?: () => void
}

const paymentStatusColor = (status: string) => {
  switch (status) {
    case 'COMPLETED': return 'text-emerald-700'
    case 'PENDING': return 'text-amber-700'
    case 'FAILED': return 'text-red-700'
    default: return 'text-gray-500'
  }
}

// Axis label without the currency prefix (chart is single-currency: KES)
const compactAmount = (v: number) =>
  v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)

// "2026-11-27" → "27 Nov" without UTC drift
const formatDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })
}

const RevenueChart: React.FC<{ trend: RevenueTrendPoint[] }> = ({ trend }) => {
  const W = 600
  const H = 200
  const padL = 44
  const padR = 12
  const padT = 12
  const padB = 26

  const max = Math.max(...trend.map(p => Math.max(p.collected, p.attempted)), 1)
  const n = trend.length
  const x = (i: number) => padL + (i * (W - padL - padR)) / Math.max(n - 1, 1)
  const y = (v: number) => H - padB - (v / max) * (H - padT - padB)
  const path = (key: 'collected' | 'attempted') =>
    trend.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ')

  const mid = Math.floor((n - 1) / 2)

  return (
    <div>
      <div className="flex items-center gap-4 text-xs text-gray-500 mb-2">
        <span className="flex items-center gap-1.5">
          <svg width="14" height="2" aria-hidden="true"><line x1="0" y1="1" x2="14" y2="1" stroke="#111827" strokeWidth="2" /></svg>
          Collected
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="14" height="2" aria-hidden="true"><line x1="0" y1="1" x2="14" y2="1" stroke="#9ca3af" strokeWidth="2" strokeDasharray="4 3" /></svg>
          Attempted
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Payment trend over the last ${n} days. Peak ${formatCurrency(max)}.`}
      >
        {[0, max / 2, max].map((v, i) => (
          <g key={i}>
            <line x1={padL} y1={y(v)} x2={W - padR} y2={y(v)} stroke="#e5e7eb" strokeWidth="1" />
            <text x={padL - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#6b7280">
              {compactAmount(v)}
            </text>
          </g>
        ))}
        <text x={padL} y={H - 8} fontSize="10" fill="#6b7280">{formatDay(trend[0].date)}</text>
        <text x={x(mid)} y={H - 8} textAnchor="middle" fontSize="10" fill="#6b7280">{formatDay(trend[mid].date)}</text>
        <text x={W - padR} y={H - 8} textAnchor="end" fontSize="10" fill="#6b7280">{formatDay(trend[n - 1].date)}</text>
        <path d={path('attempted')} fill="none" stroke="#9ca3af" strokeWidth="2" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
        <path d={path('collected')} fill="none" stroke="#111827" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

const DashboardOverview: React.FC<DashboardOverviewProps> = ({ stats, onRefresh }) => {
  const [recentPayments, setRecentPayments] = useState<Payment[]>([])
  const [paymentsLoading, setPaymentsLoading] = useState(true)
  const [paymentsError, setPaymentsError] = useState<string | null>(null)
  const [routers, setRouters] = useState<NasDevice[]>([])
  const [routersLoading, setRoutersLoading] = useState(true)
  const [routersError, setRoutersError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [, setTick] = useState(0)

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

  const fetchRouters = async () => {
    try {
      setRoutersLoading(true)
      setRoutersError(null)
      const response = await adminAPI.getNasDevices()
      if (response.success && response.data) {
        setRouters(response.data)
      } else {
        setRoutersError('Could not load routers')
      }
    } catch {
      setRoutersError('Could not load routers')
    } finally {
      setRoutersLoading(false)
    }
  }

  useEffect(() => {
    fetchRecentPayments()
    fetchRouters()
  }, [])

  // "Updated X ago" tracks the last successful stats load
  useEffect(() => {
    if (stats) setUpdatedAt(new Date())
  }, [stats])

  // Re-render once a minute so relative timestamps stay honest
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 60000)
    return () => clearInterval(id)
  }, [])

  if (!stats) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-sub">Network and billing at a glance</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-hidden="true">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="card p-5 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/2 mb-3"></div>
              <div className="h-7 bg-gray-200 rounded w-3/4"></div>
            </div>
          ))}
        </div>
        <div className="card p-5">
          <p className="text-sm text-gray-600 mb-3">Could not load dashboard stats.</p>
          {onRefresh && (
            <button onClick={onRefresh} className="btn-secondary btn-sm">Retry</button>
          )}
        </div>
      </div>
    )
  }

  const statCards = [
    {
      title: 'Total Users',
      value: stats.totalUsers.toLocaleString(),
      sub: `${stats.activeUsers.toLocaleString()} active`,
      href: '/admin/users',
    },
    {
      title: 'Total Revenue',
      value: formatCurrency(stats.totalRevenue),
      sub: 'All completed payments',
      href: '/admin/payments',
    },
    {
      title: 'Active Sessions',
      value: stats.activeSessions.toLocaleString(),
      sub: `${stats.totalSessions.toLocaleString()} all-time`,
      href: '/admin/sessions',
    },
    {
      title: "Today's Revenue",
      value: formatCurrency(stats.todayRevenue),
      sub: 'Completed today',
      href: '/admin/payments',
    },
  ]

  const trendIsEmpty = stats.revenueTrend.every(p => p.collected === 0 && p.attempted === 0)
  const distributionIsEmpty = stats.planDistribution.every(p => p.count === 0)

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header + last-updated */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-sub">Network and billing at a glance</p>
        </div>
        <div className="flex items-center gap-2">
          {updatedAt && (
            <span className="text-xs text-gray-500">Updated {formatRelativeTime(updatedAt)}</span>
          )}
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="btn-icon"
              aria-label="Refresh dashboard"
              title="Refresh dashboard"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <Link
            key={stat.title}
            to={stat.href}
            className="card p-5 hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="stat-label">{stat.title}</p>
              <ArrowUpRight className="w-4 h-4 text-gray-400 flex-shrink-0" aria-hidden="true" />
            </div>
            <p className="stat-value mt-1">{stat.value}</p>
            <p className="text-xs text-gray-500 mt-1">{stat.sub}</p>
          </Link>
        ))}
      </div>

      {/* Recent payments + plan distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-gray-900">Recent Payments</h2>
            <Link to="/admin/payments" className="btn-ghost btn-sm">View all</Link>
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
              <button onClick={fetchRecentPayments} className="btn-secondary btn-sm">Retry</button>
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
                      {payment.plan?.name || 'Payment'} · {formatRelativeTime(payment.createdAt)}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-medium text-gray-900">{formatCurrency(payment.amount)}</p>
                    <p className={`text-xs font-medium ${paymentStatusColor(payment.status)}`}>
                      {payment.status.charAt(0) + payment.status.slice(1).toLowerCase()}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-base font-semibold text-gray-900 mb-3">Sessions by Plan</h2>
          {distributionIsEmpty ? (
            <p className="text-sm text-gray-500">No sessions recorded yet.</p>
          ) : (
            <ul className="space-y-4">
              {stats.planDistribution.map((plan) => (
                <li key={plan.planId}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-gray-700 truncate">{plan.name}</span>
                    <span className="text-gray-500 flex-shrink-0 tabular-nums">
                      {plan.count} · {plan.percent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 bg-gray-100" aria-hidden="true">
                    <div className="h-full bg-gray-900" style={{ width: `${plan.percent}%` }}></div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Revenue trend + routers */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card p-5 xl:col-span-2">
          <h2 className="text-base font-semibold text-gray-900 mb-3">Revenue — Last 30 Days</h2>
          {trendIsEmpty ? (
            <p className="text-sm text-gray-500">No payments in the last 30 days.</p>
          ) : (
            <RevenueChart trend={stats.revenueTrend} />
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-gray-900">Routers</h2>
            <Link to="/admin/network" className="btn-ghost btn-sm">View all</Link>
          </div>
          {routersLoading ? (
            <div className="space-y-3" aria-hidden="true">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-10 bg-gray-100 rounded animate-pulse"></div>
              ))}
            </div>
          ) : routersError ? (
            <div className="text-sm">
              <p className="text-gray-600 mb-3">{routersError}</p>
              <button onClick={fetchRouters} className="btn-secondary btn-sm">Retry</button>
            </div>
          ) : routers.length === 0 ? (
            <p className="text-sm text-gray-500">No routers registered.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {routers.slice(0, 6).map((router) => (
                <li key={router.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{router.name}</p>
                    <p className="text-xs text-gray-500 truncate">{router.host}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className={`text-xs font-medium ${router.isActive ? 'text-emerald-700' : 'text-gray-500'}`}>
                      {router.isActive ? 'Active' : 'Inactive'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {router.lastSeenAt ? formatRelativeTime(router.lastSeenAt) : 'Never seen'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

export default DashboardOverview