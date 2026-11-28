import React, { useState, useEffect } from 'react'
import { adminAPI } from '../services/api'
import { formatCurrency } from '../utils/formatters'
import toast from 'react-hot-toast'
import type { Payment, PaymentsResponse } from '../types'

const PaymentsManagement: React.FC = () => {
  const [payments, setPayments] = useState<Payment[]>([])
  const [summary, setSummary] = useState<PaymentsResponse['summary'] | null>(null)
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    fetchPayments()
  }, [currentPage, statusFilter])

  const fetchPayments = async () => {
    try {
      setLoading(true)
      const response = await adminAPI.getPayments({
        page: currentPage,
        limit: 10,
        status: statusFilter === 'all' ? undefined : statusFilter
      })
      
      if (response.success && response.data) {
        setPayments(response.data.payments)
        setTotalPages(response.data.pagination.pages)
        setSummary(response.data.summary)
      }
    } catch (error) {
      toast.error('Failed to load payments')
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'text-emerald-700'
      case 'PENDING': return 'text-amber-700'
      case 'FAILED': return 'text-red-700'
      default: return 'text-gray-500'
    }
  }

  const exportCsv = () => {
    if (payments.length === 0) {
      toast.error('Nothing to export on this page')
      return
    }
    const header = ['id', 'customer', 'plan', 'amount', 'currency', 'method', 'status', 'receipt', 'createdAt']
    const rows = payments.map(p => [
      p.id,
      p.user ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim() || p.user.phone : '',
      p.plan?.name || '',
      p.amount,
      p.currency,
      p.paymentMethod,
      p.status,
      p.mpesaReceiptNumber || '',
      p.createdAt
    ])
    const csv = [header, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `payments-page-${currentPage}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const statCards = summary
    ? [
        { label: 'Completed revenue', value: formatCurrency(summary.completedRevenue) },
        { label: 'Completed', value: summary.completed.toLocaleString() },
        { label: 'Pending', value: summary.pending.toLocaleString() },
        { label: 'Failed', value: summary.failed.toLocaleString() },
      ]
    : []

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2">
        <div>
          <h1 className="page-title">Payments</h1>
          <p className="page-sub">Track and manage all payment transactions</p>
        </div>
        <button onClick={exportCsv} className="btn-secondary">
          Export page as CSV
        </button>
      </div>

      {/* Stats */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {statCards.map(card => (
            <div key={card.label} className="card p-5">
              <p className="stat-label mb-1">{card.label}</p>
              <p className="stat-value">{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="card p-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="w-full sm:w-64">
            <label htmlFor="payment-status" className="label">Filter by Status</label>
            <select
              id="payment-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="select"
            >
              <option value="all">All Payments</option>
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Payments Table */}
      <div className="card overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100">
          <h3 className="text-base font-semibold text-gray-900">Payment History</h3>
        </div>
        
        {loading ? (
          <div className="p-8 sm:p-12 text-center">
            <div className="loading-spinner mx-auto"></div>
            <p className="text-gray-500 mt-4">Loading payments...</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Transaction</th>
                    <th>Customer</th>
                    <th>Plan</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {payment.id.slice(0, 8)}...
                          </div>
                          {payment.mpesaReceiptNumber && (
                            <div className="text-xs text-gray-500 mt-1">
                              Receipt: {payment.mpesaReceiptNumber}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {payment.user?.firstName && payment.user?.lastName 
                              ? `${payment.user.firstName} ${payment.user.lastName}`
                              : payment.user?.phone || 'Unknown'
                            }
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            {payment.user?.phone}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="text-sm font-medium text-gray-900">
                          {payment.plan?.name || 'Unknown Plan'}
                        </div>
                      </td>
                      <td>
                        <div className="text-sm font-semibold text-gray-900">
                          {formatCurrency(payment.amount)}
                        </div>
                      </td>
                      <td>
                        <div className="text-sm text-gray-700">
                          {payment.paymentMethod}
                        </div>
                      </td>
                      <td>
                        <span className={`text-sm font-medium ${getStatusColor(payment.status)}`}>
                          {payment.status}
                        </span>
                      </td>
                      <td>
                        <div className="text-sm text-gray-900">
                          {new Date(payment.createdAt).toLocaleDateString()}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          {new Date(payment.createdAt).toLocaleTimeString()}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-gray-100">
              {payments.map((payment) => (
                <div key={payment.id} className="p-4 hover:bg-gray-50 transition-colors">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex-1">
                      <div className="text-sm font-medium text-gray-900">
                        {payment.user?.firstName && payment.user?.lastName 
                          ? `${payment.user.firstName} ${payment.user.lastName}`
                          : payment.user?.phone || 'Unknown'
                        }
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {payment.user?.phone}
                      </div>
                    </div>
                    <span className={`text-sm font-medium ${getStatusColor(payment.status)}`}>
                      {payment.status}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-gray-500 text-xs">Plan</div>
                      <div className="font-medium text-gray-900">{payment.plan?.name || 'Unknown Plan'}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs">Amount</div>
                      <div className="font-semibold text-gray-900">{formatCurrency(payment.amount)}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs">Method</div>
                      <div className="text-gray-700">{payment.paymentMethod}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs">Date</div>
                      <div className="text-gray-700">{new Date(payment.createdAt).toLocaleDateString()}</div>
                    </div>
                  </div>
                  
                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <div className="text-xs text-gray-500">
                      Transaction: {payment.id.slice(0, 8)}...
                      {payment.mpesaReceiptNumber && (
                        <span className="ml-2">Receipt: {payment.mpesaReceiptNumber}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 sm:px-6 py-4 border-t border-gray-200 bg-gray-50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-700">
              Page {currentPage} of {totalPages}
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="btn-secondary"
              >
                Previous
              </button>
              <button
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="btn-secondary"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default PaymentsManagement