import React, { useState, useEffect } from 'react'
import { Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X, RefreshCw } from 'lucide-react'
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
      <div className={`fixed inset-y-0 left-0 z-50 w-64 lg:w-72 bg-white border-r border-gray-200 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="flex items-center justify-between h-16 px-6 border-b border-gray-200">
          <div>
            <span className="text-lg font-semibold text-gray-900">Qrouter</span>
            <p className="text-xs text-gray-500">Admin Portal</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden btn-icon"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="mt-4 h-full flex flex-col">
          <div className="flex-1 space-y-1 px-3">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href || 
                (item.href !== '/admin' && location.pathname.startsWith(item.href))
              
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`block px-3 py-2 text-sm rounded-lg transition-colors ${
                    isActive
                      ? 'bg-gray-100 text-gray-900 font-medium'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setSidebarOpen(false)}
                >
                  {item.name}
                </Link>
              )
            })}
          </div>

          <div className="p-4 border-t border-gray-200">
            <p className="px-3 pb-2 text-xs text-gray-500 truncate">
              {user?.firstName || 'Admin'}{user?.role ? ` · ${user.role}` : ''}
            </p>
            <button
              onClick={handleLogout}
              className="flex items-center w-full px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4 mr-3" />
              Sign Out
            </button>
          </div>
        </nav>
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
                  <span className="text-gray-300">|</span>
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