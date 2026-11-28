import React, { useState, useEffect, useCallback } from 'react'
import { Plus, Trash2, Search, Download, X } from 'lucide-react'
import { adminAPI } from '../services/api'
import { formatCurrency, formatDate } from '../utils/formatters'
import toast from 'react-hot-toast'
import type { Plan, Voucher, VoucherStats, VoucherStatus } from '../types'

const STATUS_TABS: { key: VoucherStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unused', label: 'Unused' },
  { key: 'redeemed', label: 'Redeemed' },
  { key: 'expired', label: 'Expired' }
]

const VouchersManagement: React.FC = () => {
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [stats, setStats] = useState<VoucherStats | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [status, setStatus] = useState<VoucherStatus | 'all'>('all')
  const [planFilter, setPlanFilter] = useState('')
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [formData, setFormData] = useState({
    planId: '',
    quantity: '50',
    expiresInDays: '30',
    prefix: ''
  })

  const fetchVouchers = useCallback(async () => {
    try {
      const params: Record<string, unknown> = { page, limit: 20 }
      if (status !== 'all') params.status = status
      if (planFilter) params.planId = planFilter
      if (search.trim()) params.search = search.trim()

      const response = await adminAPI.getVouchers(params as any)
      if (response.success && response.data) {
        setVouchers(response.data.vouchers)
        setPages(response.data.pagination.pages)
        setTotal(response.data.pagination.total)
      }
    } catch (error) {
      toast.error('Failed to load vouchers')
    } finally {
      setLoading(false)
    }
  }, [page, status, planFilter, search])

  const fetchStats = async () => {
    try {
      const response = await adminAPI.getVoucherStats()
      if (response.success && response.data) setStats(response.data)
    } catch (error) {
      /* stats are non-critical */
    }
  }

  const fetchPlans = async () => {
    try {
      const response = await adminAPI.getPlans()
      if (response.success && response.data) setPlans(response.data)
    } catch (error) {
      toast.error('Failed to load plans')
    }
  }

  useEffect(() => {
    fetchVouchers()
  }, [fetchVouchers])

  useEffect(() => {
    fetchStats()
    fetchPlans()
  }, [])

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.planId) {
      toast.error('Select a plan')
      return
    }
    setGenerating(true)
    try {
      const response = await adminAPI.createVouchers({
        planId: formData.planId,
        quantity: parseInt(formData.quantity, 10),
        expiresInDays: parseInt(formData.expiresInDays, 10) || undefined,
        prefix: formData.prefix.trim() || undefined
      })
      if (response.success && response.data) {
        toast.success(`${response.data.quantity} vouchers generated`)
        setShowModal(false)
        fetchVouchers()
        fetchStats()
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to generate vouchers')
    } finally {
      setGenerating(false)
    }
  }

  const handleDelete = async (voucher: Voucher) => {
    if (!confirm(`Delete voucher ${voucher.code}?`)) return
    try {
      const response = await adminAPI.deleteVoucher(voucher.id)
      if (response.success) {
        toast.success('Voucher deleted')
        fetchVouchers()
        fetchStats()
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete voucher')
    }
  }

  const handleExportCsv = () => {
    if (vouchers.length === 0) {
      toast.error('Nothing to export')
      return
    }
    const header = 'Code,Plan,Amount,Status,Created,Expires,Redeemed At'
    const rows = vouchers.map(v => [
      v.code,
      v.plan?.name ?? '',
      v.amount ?? '',
      voucherStatus(v),
      formatDate(v.createdAt),
      formatDate(v.expiresAt),
      v.redeemedAt ? formatDate(v.redeemedAt) : ''
    ].join(','))
    const csv = [header, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `vouchers-${status}-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const voucherStatus = (v: Voucher): VoucherStatus => {
    if (v.isRedeemed) return 'redeemed'
    if (new Date(v.expiresAt) <= new Date()) return 'expired'
    return 'unused'
  }

  const statusBadge = (v: Voucher) => {
    const s = voucherStatus(v)
    if (s === 'redeemed') {
      return <span className="text-sm text-emerald-700">Redeemed</span>
    }
    if (s === 'expired') {
      return <span className="text-sm text-red-700">Expired</span>
    }
    return <span className="text-sm text-gray-600">Unused</span>
  }

  const statCards = [
    { label: 'Total', value: stats?.total ?? 0 },
    { label: 'Unused', value: stats?.unused ?? 0 },
    { label: 'Redeemed', value: stats?.redeemed ?? 0 },
    { label: 'Expired', value: stats?.expired ?? 0 }
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="page-title">Vouchers</h1>
          <p className="page-sub">Generate and manage prepaid access codes</p>
        </div>
        <div className="flex gap-3">
          <button onClick={handleExportCsv} className="btn-secondary">
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button onClick={() => setShowModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            Generate Vouchers
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(card => (
          <div key={card.label} className="card p-5">
            <p className="stat-label mb-1">{card.label}</p>
            <p className="stat-value">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col sm:flex-row gap-4">
        <div className="flex rounded-md border border-gray-200 overflow-hidden self-start">
          {STATUS_TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => { setStatus(tab.key); setPage(1) }}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                status === tab.key ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={planFilter}
          onChange={(e) => { setPlanFilter(e.target.value); setPage(1) }}
          className="select w-auto"
        >
          <option value="">All plans</option>
          {plans.map(plan => (
            <option key={plan.id} value={plan.id}>{plan.name}</option>
          ))}
        </select>

        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search by code…"
            className="input pl-10"
          />
        </div>
      </div>

      {/* Voucher table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Code</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Created</th>
                <th>Expires</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={7}>
                      <div className="h-4 bg-gray-100 rounded"></div>
                    </td>
                  </tr>
                ))
              ) : vouchers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                    No vouchers found. Generate your first batch to get started.
                  </td>
                </tr>
              ) : (
                vouchers.map(voucher => (
                  <tr key={voucher.id}>
                    <td>
                      <span className="font-mono text-sm font-medium text-gray-900">{voucher.code}</span>
                    </td>
                    <td>{voucher.plan?.name ?? '—'}</td>
                    <td>{voucher.amount != null ? formatCurrency(voucher.amount) : '—'}</td>
                    <td>{statusBadge(voucher)}</td>
                    <td className="text-gray-500">{formatDate(voucher.createdAt)}</td>
                    <td className="text-gray-500">{formatDate(voucher.expiresAt)}</td>
                    <td className="text-right">
                      {!voucher.isRedeemed && (
                        <button
                          onClick={() => handleDelete(voucher)}
                          className="btn-icon hover:text-red-600 hover:bg-red-50"
                          title="Delete voucher"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-sm text-gray-500">{total} vouchers</span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn-secondary btn-sm disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 py-1.5 text-sm text-gray-600">Page {page} of {pages}</span>
              <button
                onClick={() => setPage(p => Math.min(pages, p + 1))}
                disabled={page >= pages}
                className="btn-secondary btn-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Generate modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">Generate Vouchers</h2>
              <button onClick={() => setShowModal(false)} className="btn-ghost">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGenerate} className="modal-body">
              <div>
                <label className="label">Plan</label>
                <select
                  required
                  value={formData.planId}
                  onChange={(e) => setFormData({ ...formData, planId: e.target.value })}
                  className="select"
                >
                  <option value="">Select a plan…</option>
                  {plans.filter(p => p.isActive).map(plan => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {formatCurrency(plan.price)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Quantity</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="500"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="input"
                    placeholder="50"
                  />
                </div>
                <div>
                  <label className="label">Valid for (days)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="3650"
                    value={formData.expiresInDays}
                    onChange={(e) => setFormData({ ...formData, expiresInDays: e.target.value })}
                    className="input"
                    placeholder="30"
                  />
                </div>
              </div>

              <div>
                <label className="label">
                  Batch prefix <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={8}
                  pattern="[A-Za-z0-9]*"
                  value={formData.prefix}
                  onChange={(e) => setFormData({ ...formData, prefix: e.target.value })}
                  className="input uppercase"
                  placeholder="e.g. KIB"
                />
                <p className="text-xs text-gray-500 mt-1">Codes look like: KIB-XXXX-XXXX-XXXX</p>
              </div>

              <div className="modal-foot -mx-5 -mb-4 mt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generating}
                  className="btn-primary flex-1"
                >
                  {generating ? 'Generating…' : 'Generate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default VouchersManagement
