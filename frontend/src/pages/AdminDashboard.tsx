import React, { useState, useEffect } from 'react'
import { Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { adminAPI } from '../services/api'
import { formatCurrency } from '../utils/formatters'
import toast from 'react-hot-toast'
import type { DashboardStats } from '../types'

// Dashboard components
import DashboardOverview from '../components/DashboardOverview'
import UsersManagement from '../components/UsersManagement'
import PlansManagement from '../components/PlansManagement'
import SessionsManagement from '../components/SessionsManagement'
import PaymentsManagement from '../components/PaymentsManagement'
import BillingManagement from '../components/BillingManagement'
import NetworkManagement from '../components/NetworkManagement'
import VouchersManagement from '../components/VouchersManagement'
import SettingsPage from '../components/SettingsPage'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

// Real current-date calendar with working month navigation.
const SidebarCalendar: React.FC = () => {
  const [view, setView] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const today = new Date()

  const year = view.getFullYear()
  const month = view.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  // Monday-first offset: 0 = Monday
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7

  const days: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (days.length % 7 !== 0) days.push(null)

  const isToday = (d: number) =>
    d === today.getDate() && month === today.getMonth() && year === today.getFullYear()

  const step = (delta: number) => setView(new Date(year, month + delta, 1))

  const monthLabel = view.toLocaleDateString('en-KE', { month: 'long', year: 'numeric' })

  return (
    <div className="px-4 py-4 border-t border-gray-800">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-gray-300" aria-live="polite">{monthLabel}</span>
        <span className="flex gap-1">
          <button
            onClick={() => step(-1)}
            className="p-1 text-gray-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-gray-600 rounded"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => step(1)}
            className="p-1 text-gray-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-gray-600 rounded"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label={monthLabel}>
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="text-[10px] leading-5 text-gray-500" aria-hidden="true">{d}</span>
        ))}
        {days.map((d, i) => (
          <span
            key={i}
            className={`text-xs leading-6 ${
              d === null
                ? 'text-gray-700'
                : isToday(d)
                  ? 'bg-gray-800 text-white font-semibold rounded'
                  : 'text-gray-400'
            }`}
          >
            {d ?? ''}
          </span>
        ))}
      </div>
    </div>
  )
}

const AdminDashboard: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    fetchDashboardStats()
  }, [])

  const fetchDashboardStats = async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true)
      const response = await adminAPI.getDashboardStats()
      if (response.success && response.data) {
        setStats(response.data)
      }
    } catch (error) {
      toast.error('Failed to load dashboard stats')
    } finally {
      setLoading(false)
      if (showRefreshing) setRefreshing(false)
    }
  }

  const navigation = [
    { name: 'Dashboard', href: '/admin' },
    { name: 'Users', href: '/admin/users' },
    { name: 'Plans', href: '/admin/plans' },
    { name: 'Vouchers', href: '/admin/vouchers' },
    { name: 'Sessions', href: '/admin/sessions' },
    { name: 'Payments', href: '/admin/payments' },
    { name: 'Billing', href: '/admin/billing' },
    { name: 'Network', href: '/admin/network' },
    { name: 'Settings', href: '/admin/settings' },
  ]

  const handleLogout = () => {
    logout()
    navigate('/admin/login')
    toast.success('Logged out successfully')
  }

  const handleRefresh = () => {
    fetchDashboardStats(true)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="loading-spinner"></div>
      </div>
    )
  }

  const profileName = user
    ? `${user.firstName}${user.lastName ? ` ${user.lastName}` : ''}`
    : 'Admin'
  const profileInitials = profileName
    .split(' ')
    .map(p => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-50 w-64 lg:w-72 bg-gray-900 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 overflow-y-auto ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="flex items-center justify-between h-16 px-6 border-b border-gray-800">
          <span className="text-lg font-semibold text-white">Qrouter</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-gray-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-gray-600 rounded"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Profile */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-800">
          <span className="avatar !bg-gray-800 !text-gray-200 !border-gray-700" aria-hidden="true">
            {profileInitials}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{profileName}</p>
            <p className="text-xs text-gray-400 truncate">{user?.role || 'Administrator'}</p>
          </div>
        </div>

        <nav className="py-4">
          <div className="space-y-1 px-3">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href ||
                (item.href !== '/admin' && location.pathname.startsWith(item.href))

              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`block px-3 py-2 text-sm rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-gray-600 ${
                    isActive
                      ? 'bg-gray-800 text-white font-medium'
                      : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setSidebarOpen(false)}
                >
                  {item.name}
                </Link>
              )
            })}
          </div>

          <div className="mt-4 px-3">
            <button
              onClick={handleLogout}
              className="flex items-center w-full px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-white rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-gray-600"
            >
              <LogOut className="w-4 h-4 mr-3" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </nav>

        <SidebarCalendar />
      </div>

      {/* Main content */}
      <div className="lg:pl-64 xl:pl-72">
        {/* Top bar */}
        <div className="bg-white border-b border-gray-200">
          <div className="flex items-center justify-between h-16 px-6">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden btn-icon"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-4 ml-auto">
              {stats && (
                <div className="hidden lg:flex items-center space-x-4 text-sm text-gray-600">
                  <span>
                    <span className="font-medium text-gray-900">{formatCurrency(stats.todayRevenue)}</span> today
                  </span>
                  <span className="text-gray-300" aria-hidden="true">|</span>
                  <span>
                    <span className="font-medium text-gray-900">{stats.activeSessions}</span> active
                  </span>
                </div>
              )}

              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="btn-icon disabled:opacity-50"
                title="Refresh data"
                aria-label="Refresh data"
              >
                <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Page content */}
        <main className="bg-gray-50 min-h-screen">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <Routes>
              <Route path="/" element={<DashboardOverview stats={stats} onRefresh={handleRefresh} />} />
              <Route path="/users" element={<UsersManagement />} />
              <Route path="/plans" element={<PlansManagement />} />
              <Route path="/vouchers" element={<VouchersManagement />} />
              <Route path="/sessions" element={<SessionsManagement />} />
              <Route path="/payments" element={<PaymentsManagement />} />
              <Route path="/billing" element={<BillingManagement />} />
              <Route path="/network" element={<NetworkManagement />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  )
}

export default AdminDashboard