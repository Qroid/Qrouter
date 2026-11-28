import React, { useState, useEffect } from 'react'
import { Radio, Plus, RefreshCw, Activity, AlertTriangle, Power } from 'lucide-react'
import { adminAPI } from '../services/api'
import { formatDate, formatBytes } from '../utils/formatters'
import toast from 'react-hot-toast'
import type { NasDevice, NasType, NetworkOverview } from '../types'

const severityClass = (severity: string): string => {
  switch (severity) {
    case 'CRITICAL':
      return 'text-red-700'
    case 'WARNING':
      return 'text-amber-700'
    default:
      return 'text-gray-600'
  }
}

const emptyOverview: NetworkOverview = { devices: [], alerts: [], activeSessions: [] }

const NetworkManagement: React.FC = () => {
  const [overview, setOverview] = useState<NetworkOverview>(emptyOverview)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [newDevice, setNewDevice] = useState({
    name: '',
    host: '',
    type: 'MIKROTIK' as NasType,
    apiPort: '8728',
    username: '',
    password: '',
    secret: '',
    location: ''
  })

  useEffect(() => {
    fetchOverview()
  }, [])

  const fetchOverview = async () => {
    try {
      setLoading(true)
      const response = await adminAPI.getNetworkOverview()
      if (response.success && response.data) {
        setOverview(response.data)
      }
    } catch (error) {
      toast.error('Failed to load network overview')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!newDevice.name || !newDevice.host) {
      toast.error('Name and host are required')
      return
    }

    try {
      setSubmitting(true)
      const response = await adminAPI.createNasDevice({
        name: newDevice.name,
        host: newDevice.host,
        type: newDevice.type,
        apiPort: parseInt(newDevice.apiPort, 10) || 8728,
        username: newDevice.username || undefined,
        password: newDevice.password || undefined,
        secret: newDevice.secret || undefined,
        location: newDevice.location || undefined
      })

      if (response.success) {
        toast.success('Router added')
        setNewDevice({
          name: '',
          host: '',
          type: 'MIKROTIK',
          apiPort: '8728',
          username: '',
          password: '',
          secret: '',
          location: ''
        })
        setShowForm(false)
        fetchOverview()
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to add router')
    } finally {
      setSubmitting(false)
    }
  }

  const handleTest = async (device: NasDevice) => {
    try {
      setTestingId(device.id)
      const response = await adminAPI.testNasDevice(device.id)
      if (response.success && response.data) {
        const { reachable, error } = response.data
        if (reachable) {
          toast.success(`${device.name} is reachable`)
        } else {
          toast.error(`${device.name} unreachable${error ? `: ${error}` : ''}`)
        }
        fetchOverview()
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Connection test failed')
    } finally {
      setTestingId(null)
    }
  }

  const handleDisconnect = async (sessionId: string, username?: string) => {
    if (!confirm(`Disconnect ${username ?? sessionId} from the network?`)) {
      return
    }

    try {
      const response = await adminAPI.disconnectNasSession(sessionId)
      if (response.success && response.data) {
        toast.success(response.data.message)
        fetchOverview()
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to disconnect session')
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2">
        <div>
          <h1 className="page-title">
            Network
          </h1>
          <p className="page-sub">Routers, live sessions and network health</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowForm((v) => !v)}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Add router
          </button>
          <button
            onClick={fetchOverview}
            className="btn-secondary"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Add router form */}
      {showForm && (
        <div className="card p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
            <Radio className="w-4 h-4 mr-2 text-brand-600" />
            Register a router
          </h2>

          <form onSubmit={handleCreateDevice} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              value={newDevice.name}
              onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
              placeholder="Name (e.g. Karen Tower)"
              className="input"
            />
            <input
              value={newDevice.host}
              onChange={(e) => setNewDevice({ ...newDevice, host: e.target.value })}
              placeholder="Host / IP"
              className="input"
            />
            <select
              value={newDevice.type}
              onChange={(e) => setNewDevice({ ...newDevice, type: e.target.value as NasType })}
              className="select"
            >
              <option value="MIKROTIK">MikroTik</option>
              <option value="UBIQUITI">Ubiquiti</option>
              <option value="CISCO">Cisco</option>
              <option value="RADIUS">RADIUS</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              value={newDevice.apiPort}
              onChange={(e) => setNewDevice({ ...newDevice, apiPort: e.target.value })}
              placeholder="API port"
              className="input"
            />
            <input
              value={newDevice.username}
              onChange={(e) => setNewDevice({ ...newDevice, username: e.target.value })}
              placeholder="Username"
              className="input"
            />
            <input
              type="password"
              value={newDevice.password}
              onChange={(e) => setNewDevice({ ...newDevice, password: e.target.value })}
              placeholder="Password"
              className="input"
            />
            <input
              value={newDevice.location}
              onChange={(e) => setNewDevice({ ...newDevice, location: e.target.value })}
              placeholder="Location (optional)"
              className="input"
            />
            <input
              type="password"
              value={newDevice.secret}
              onChange={(e) => setNewDevice({ ...newDevice, secret: e.target.value })}
              placeholder="RADIUS secret (optional)"
              className="input"
            />
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
            >
              Save router
            </button>
          </form>
        </div>
      )}

      {/* Alerts */}
      {overview.alerts.length > 0 && (
        <div className="bg-red-50 border border-red-100 rounded-lg p-4">
          <h3 className="text-sm font-bold text-red-800 flex items-center mb-3">
            <AlertTriangle className="w-4 h-4 mr-2" />
            {overview.alerts.length} open alert{overview.alerts.length !== 1 ? 's' : ''}
          </h3>
          <ul className="space-y-2">
            {overview.alerts.map((alert) => (
              <li key={alert.id} className="flex items-start justify-between gap-4 text-sm">
                <div>
                  <span className={`text-xs font-medium mr-2 ${severityClass(alert.severity)}`}>
                    {alert.severity}
                  </span>
                  <span className="text-gray-800 font-medium">{alert.title}</span>
                  {alert.message && <span className="text-gray-500"> · {alert.message}</span>}
                </div>
                <span className="text-gray-400 whitespace-nowrap">{formatDate(alert.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Devices */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Routers</h2>
          <span className="text-sm text-gray-500">{overview.devices.length} device(s)</span>
        </div>

        {loading && overview.devices.length === 0 ? (
          <div className="p-8 text-center text-gray-500">Loading devices…</div>
        ) : overview.devices.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No routers registered yet. Add one to start monitoring the network.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Host</th>
                  <th>Location</th>
                  <th>Last seen</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {overview.devices.map((device) => (
                  <tr key={device.id}>
                    <td className="font-medium text-gray-900">{device.name}</td>
                    <td>{device.type}</td>
                    <td>
                      {device.host}:{device.apiPort}
                    </td>
                    <td>{device.location ?? '—'}</td>
                    <td>
                      {device.lastSeenAt ? formatDate(device.lastSeenAt) : 'Never'}
                    </td>
                    <td className="text-right">
                      <button
                        onClick={() => handleTest(device)}
                        disabled={testingId === device.id}
                        className="btn-secondary btn-sm"
                      >
                        {testingId === device.id ? 'Testing…' : 'Test'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live sessions */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900 flex items-center">
            <Activity className="w-4 h-4 mr-2 text-emerald-600" />
            Live sessions
          </h2>
          <span className="text-sm text-gray-500">{overview.activeSessions.length} online</span>
        </div>

        {overview.activeSessions.length === 0 ? (
          <div className="p-8 text-center text-gray-500">No active sessions reported by your routers.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Router</th>
                  <th>IP</th>
                  <th>MAC</th>
                  <th>Usage</th>
                  <th>Uptime</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {overview.activeSessions.map((session) => (
                  <tr key={`${session.deviceId ?? 'nas'}-${session.sessionId}`}>
                    <td className="font-medium text-gray-900">{session.username ?? '—'}</td>
                    <td>{session.deviceName ?? '—'}</td>
                    <td>{session.ipAddress ?? '—'}</td>
                    <td>{session.macAddress ?? '—'}</td>
                    <td>
                      {formatBytes(session.bytesIn + session.bytesOut)}
                    </td>
                    <td>{session.uptime ?? '—'}</td>
                    <td className="text-right">
                      <button
                        onClick={() => handleDisconnect(session.sessionId, session.username)}
                        className="btn btn-sm bg-red-600 text-white hover:bg-red-700"
                      >
                        <Power className="w-3 h-3" />
                        Disconnect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default NetworkManagement
