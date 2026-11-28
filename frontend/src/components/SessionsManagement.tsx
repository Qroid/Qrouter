import React, { useState, useEffect } from 'react'
import { Power } from 'lucide-react'
import { adminAPI } from '../services/api'
import { formatCurrency } from '../utils/formatters'
import toast from 'react-hot-toast'
import type { Session } from '../types'

const SessionsManagement: React.FC = () => {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    fetchSessions()
  }, [currentPage, statusFilter])

  const fetchSessions = async () => {
    try {
      setLoading(true)
      const response = await adminAPI.getSessions({
        page: currentPage,
        limit: 10,
        status: statusFilter === 'all' ? undefined : statusFilter
      })
      
      if (response.success && response.data) {
        setSessions(response.data.sessions)
        setTotalPages(response.data.pagination.pages)
      }
    } catch (error) {
      toast.error('Failed to load sessions')
    } finally {
      setLoading(false)
    }
  }

  const handleTerminateSession = async (sessionId: string) => {
    if (confirm('Are you sure you want to terminate this session?')) {
      try {
        await adminAPI.terminateSession(sessionId)
        toast.success('Session terminated successfully')
        fetchSessions()
      } catch (error) {
        toast.error('Failed to terminate session')
      }
    }
  }

  const formatDuration = (start: string, end?: string) => {
    const startTime = new Date(start)
    const endTime = end ? new Date(end) : new Date()
    const diff = endTime.getTime() - startTime.getTime()
    const hours = Math.floor(diff / (1000 * 60 * 60))
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    return `${hours}h ${minutes}m`
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="page-title">Sessions</h1>
          <p className="page-sub">Monitor and manage active user sessions</p>
        </div>
        <button 
          onClick={fetchSessions}
          className="btn-primary"
        >
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="w-full sm:w-64">
            <label className="label">Filter by Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="select"
            >
              <option value="all">All Sessions</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRED">Expired</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="card overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Active Sessions</h3>
        </div>
        
        {loading ? (
          <div className="p-8 text-center">
            <div className="loading-spinner mx-auto"></div>
            <p className="text-gray-500 mt-2">Loading sessions...</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Duration</th>
                    <th>Data Used</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((session) => (
                    <tr key={session.id}>
                      <td>
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {session.user?.firstName && session.user?.lastName 
                              ? `${session.user.firstName} ${session.user.lastName}`
                              : session.user?.phone || 'Unknown User'
                            }
                          </div>
                          <div className="text-sm text-gray-500">
                            {session.ipAddress || 'No IP'}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="text-sm font-medium text-gray-900">
                          {session.plan?.name || 'Unknown Plan'}
                        </div>
                        <div className="text-sm text-gray-500">
                          {session.plan?.price ? formatCurrency(session.plan.price) : 'N/A'}
                        </div>
                      </td>
                      <td>
                        <span className={`text-sm font-medium ${
                          session.status === 'ACTIVE' ? 'text-emerald-700' :
                          session.status === 'EXPIRED' ? 'text-amber-700' :
                          'text-red-700'
                        }`}>
                          {session.status}
                        </span>
                      </td>
                      <td>
                        <div className="text-sm text-gray-900">
                          {formatDuration(session.startTime, session.endTime)}
                        </div>
                        <div className="text-sm text-gray-500">
                          Started: {new Date(session.startTime).toLocaleTimeString()}
                        </div>
                      </td>
                      <td>
                        <div className="text-sm text-gray-900">
                          {session.dataUsed ? `${(Number(session.dataUsed) / (1024 * 1024)).toFixed(2)} MB` : '0 MB'}
                        </div>
                      </td>
                      <td>
                        {session.status === 'ACTIVE' && (
                          <button
                            onClick={() => handleTerminateSession(session.id)}
                            className="text-red-600 hover:text-red-800 transition-colors flex items-center"
                          >
                            <Power className="w-4 h-4 mr-1" />
                            Terminate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-gray-100">
              {sessions.map((session) => (
                <div key={session.id} className="p-4 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center flex-1">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-900 truncate">
                          {session.user?.firstName && session.user?.lastName 
                            ? `${session.user.firstName} ${session.user.lastName}`
                            : session.user?.phone || 'Unknown User'
                          }
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          {session.ipAddress || 'No IP'}
                        </div>
                      </div>
                    </div>
                    <span className={`text-sm font-medium ${
                      session.status === 'ACTIVE' ? 'text-emerald-700' :
                      session.status === 'EXPIRED' ? 'text-amber-700' :
                      'text-red-700'
                    }`}>
                      {session.status}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 text-sm mb-3">
                    <div>
                      <div className="text-gray-500 text-xs">Plan</div>
                      <div className="font-medium text-gray-900">{session.plan?.name || 'Unknown Plan'}</div>
                      <div className="text-xs text-gray-500">
                        {session.plan?.price ? formatCurrency(session.plan.price) : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs">Duration</div>
                      <div className="text-gray-900">{formatDuration(session.startTime, session.endTime)}</div>
                      <div className="text-xs text-gray-500">
                        Started: {new Date(session.startTime).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <div className="text-sm text-gray-600">
                      Data: {session.dataUsed ? `${(Number(session.dataUsed) / (1024 * 1024)).toFixed(2)} MB` : '0 MB'}
                    </div>
                    {session.status === 'ACTIVE' && (
                      <button
                        onClick={() => handleTerminateSession(session.id)}
                        className="text-red-600 hover:text-red-800 transition-colors flex items-center text-sm"
                      >
                        <Power className="w-4 h-4 mr-1" />
                        Terminate
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 sm:px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-500">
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

export default SessionsManagement