import React, { useState, useEffect } from 'react'
import { Save } from 'lucide-react'
import toast from 'react-hot-toast'
import { adminAPI } from '../services/api'
import { applyBrandColor, loadBrand } from '../lib/theme'
import type { BrandingConfig, OrganizationSettings, MpesaStatus } from '../types'

const TABS = [
  { id: 'branding', name: 'Branding' },
  { id: 'general', name: 'General' },
  { id: 'mpesa', name: 'M-Pesa' },
] as const

type TabId = (typeof TABS)[number]['id']

const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('branding')

  // Branding (persisted to CaptivePortalConfig)
  const [branding, setBranding] = useState<BrandingConfig | null>(null)
  const [brandingLoading, setBrandingLoading] = useState(true)
  const [savingBranding, setSavingBranding] = useState(false)

  // General (persisted to Organization)
  const [org, setOrg] = useState<OrganizationSettings | null>(null)
  const [orgLoading, setOrgLoading] = useState(true)
  const [orgError, setOrgError] = useState<string | null>(null)
  const [savingOrg, setSavingOrg] = useState(false)

  // M-Pesa (read-only status from server env)
  const [mpesa, setMpesa] = useState<MpesaStatus | null>(null)
  const [mpesaLoading, setMpesaLoading] = useState(true)
  const [mpesaError, setMpesaError] = useState<string | null>(null)

  const fetchBranding = async () => {
    try {
      const res = await adminAPI.getBranding()
      if (res.success && res.data) setBranding(res.data)
    } catch {
      /* backend may not have a row yet — defaults shown below */
    } finally {
      setBrandingLoading(false)
    }
  }

  const fetchOrg = async () => {
    setOrgLoading(true)
    setOrgError(null)
    try {
      const res = await adminAPI.getOrganization()
      if (res.success && res.data) setOrg(res.data)
      else setOrgError('Could not load organization settings')
    } catch {
      setOrgError('Could not load organization settings')
    } finally {
      setOrgLoading(false)
    }
  }

  const fetchMpesa = async () => {
    setMpesaLoading(true)
    setMpesaError(null)
    try {
      const res = await adminAPI.getIntegrations()
      if (res.success && res.data) setMpesa(res.data.mpesa)
      else setMpesaError('Could not load M-Pesa status')
    } catch {
      setMpesaError('Could not load M-Pesa status')
    } finally {
      setMpesaLoading(false)
    }
  }

  // Load all on mount; each tab guards its own loading/error state.
  useEffect(() => {
    void fetchBranding()
    void fetchOrg()
    void fetchMpesa()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateBranding = (patch: Partial<BrandingConfig>) => {
    if (!branding) return
    setBranding({ ...branding, ...patch })
    // Preview the color live while typing
    if (patch.primaryColor && /^#[0-9a-fA-F]{6}$/.test(patch.primaryColor)) {
      applyBrandColor(patch.primaryColor)
    }
  }

  const handleSaveBranding = async () => {
    if (!branding) return
    if (!/^#[0-9a-fA-F]{6}$/.test(branding.primaryColor)) {
      toast.error('Primary color must be a #rrggbb hex value')
      return
    }
    setSavingBranding(true)
    try {
      const res = await adminAPI.updateBranding({
        title: branding.title,
        subtitle: branding.subtitle,
        logoUrl: branding.logoUrl,
        primaryColor: branding.primaryColor,
        termsUrl: branding.termsUrl,
        supportPhone: branding.supportPhone,
        supportEmail: branding.supportEmail
      })
      if (res.success && res.data) {
        setBranding(res.data)
        applyBrandColor(res.data.primaryColor)
        void loadBrand() // refresh the localStorage cache
        toast.success('Branding saved — applied across the portal and admin')
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save branding')
    } finally {
      setSavingBranding(false)
    }
  }

  const handleSaveOrg = async () => {
    if (!org) return
    if (!org.name.trim() || org.name.trim().length < 2) {
      toast.error('Organization name must be at least 2 characters')
      return
    }
    setSavingOrg(true)
    try {
      const res = await adminAPI.updateOrganization({
        name: org.name.trim(),
        email: org.email?.trim() || null,
        phone: org.phone?.trim() || null
      } as Partial<OrganizationSettings>)
      if (res.success && res.data) {
        setOrg(res.data)
        void loadBrand() // org name/contact is the portal brand fallback
        toast.success('Settings saved')
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save settings')
    } finally {
      setSavingOrg(false)
    }
  }

  const renderBrandingSettings = () => {
    if (brandingLoading) {
      return (
        <div className="flex items-center gap-3 text-sm text-gray-500 py-8" role="status">
          <div className="loading-spinner" />
          Loading branding…
        </div>
      )
    }
    if (!branding) {
      return (
        <div className="text-sm text-gray-500 py-8">
          <p className="mb-3">Branding configuration is unavailable.</p>
          <button onClick={fetchBranding} className="btn-secondary btn-sm">Retry</button>
        </div>
      )
    }
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="label" htmlFor="brand-title">Portal title</label>
            <input
              id="brand-title"
              type="text"
              value={branding.title}
              onChange={(e) => updateBranding({ title: e.target.value })}
              className="input"
              maxLength={120}
            />
            <p className="text-xs text-gray-500 mt-1">Shown on the customer portal and login screen.</p>
          </div>
          <div>
            <label className="label" htmlFor="brand-subtitle">Subtitle</label>
            <input
              id="brand-subtitle"
              type="text"
              value={branding.subtitle ?? ''}
              onChange={(e) => updateBranding({ subtitle: e.target.value || null })}
              className="input"
              maxLength={200}
            />
          </div>
          <div>
            <label className="label" htmlFor="brand-color">Primary color</label>
            <div className="flex gap-2">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(branding.primaryColor) ? branding.primaryColor : '#2563eb'}
                onChange={(e) => updateBranding({ primaryColor: e.target.value })}
                className="h-10 w-12 shrink-0 rounded-md border border-gray-300 bg-white p-1 cursor-pointer"
                title="Pick a color"
                aria-label="Pick a color"
              />
              <input
                id="brand-color"
                type="text"
                value={branding.primaryColor}
                onChange={(e) => updateBranding({ primaryColor: e.target.value })}
                className="input font-mono"
                placeholder="#2563eb"
                maxLength={7}
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Drives every accent in the app — buttons, links, the portal.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="brand-logo">Logo URL</label>
            <input
              id="brand-logo"
              type="text"
              value={branding.logoUrl ?? ''}
              onChange={(e) => updateBranding({ logoUrl: e.target.value || null })}
              className="input"
              placeholder="https://example.com/logo.png"
            />
          </div>
          <div>
            <label className="label" htmlFor="brand-phone">Support phone</label>
            <input
              id="brand-phone"
              type="tel"
              value={branding.supportPhone ?? ''}
              onChange={(e) => updateBranding({ supportPhone: e.target.value || null })}
              className="input"
              placeholder="+254 700 000 000"
            />
          </div>
          <div>
            <label className="label" htmlFor="brand-email">Support email</label>
            <input
              id="brand-email"
              type="email"
              value={branding.supportEmail ?? ''}
              onChange={(e) => updateBranding({ supportEmail: e.target.value || null })}
              className="input"
              placeholder="support@example.com"
            />
          </div>
          <div>
            <label className="label" htmlFor="brand-terms">Terms of service URL</label>
            <input
              id="brand-terms"
              type="text"
              value={branding.termsUrl ?? ''}
              onChange={(e) => updateBranding({ termsUrl: e.target.value || null })}
              className="input"
              placeholder="https://example.com/terms"
            />
          </div>
        </div>
        <button onClick={handleSaveBranding} disabled={savingBranding} className="btn-primary">
          <Save className="w-4 h-4" />
          {savingBranding ? 'Saving…' : 'Save Branding'}
        </button>
      </div>
    )
  }

  const renderGeneralSettings = () => {
    if (orgLoading) {
      return (
        <div className="flex items-center gap-3 text-sm text-gray-500 py-8" role="status">
          <div className="loading-spinner" />
          Loading settings…
        </div>
      )
    }
    if (orgError || !org) {
      return (
        <div className="text-sm text-gray-500 py-8">
          <p className="mb-3">{orgError ?? 'Settings are unavailable.'}</p>
          <button onClick={fetchOrg} className="btn-secondary btn-sm">Retry</button>
        </div>
      )
    }
    return (
      <div className="space-y-6">
        <p className="text-sm text-gray-500">
          Organization record used across invoices and the customer portal.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="label" htmlFor="org-name">Organization name</label>
            <input
              id="org-name"
              type="text"
              value={org.name}
              onChange={(e) => setOrg({ ...org, name: e.target.value })}
              className="input"
              maxLength={120}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="org-phone">Support phone</label>
            <input
              id="org-phone"
              type="tel"
              value={org.phone ?? ''}
              onChange={(e) => setOrg({ ...org, phone: e.target.value || null })}
              className="input"
              maxLength={40}
              placeholder="+254 700 000 000"
            />
          </div>
          <div>
            <label className="label" htmlFor="org-email">Support email</label>
            <input
              id="org-email"
              type="email"
              value={org.email ?? ''}
              onChange={(e) => setOrg({ ...org, email: e.target.value || null })}
              className="input"
              maxLength={120}
              placeholder="support@example.com"
            />
          </div>
          <div>
            <label className="label" htmlFor="org-timezone">Timezone</label>
            <input
              id="org-timezone"
              type="text"
              value={org.timezone}
              readOnly
              className="input bg-gray-50 text-gray-600"
            />
          </div>
        </div>
        <button onClick={handleSaveOrg} disabled={savingOrg} className="btn-primary">
          <Save className="w-4 h-4" />
          {savingOrg ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    )
  }

  const renderMpesaSettings = () => {
    if (mpesaLoading) {
      return (
        <div className="flex items-center gap-3 text-sm text-gray-500 py-8" role="status">
          <div className="loading-spinner" />
          Loading M-Pesa status…
        </div>
      )
    }
    if (mpesaError || !mpesa) {
      return (
        <div className="text-sm text-gray-500 py-8">
          <p className="mb-3">{mpesaError ?? 'M-Pesa status is unavailable.'}</p>
          <button onClick={fetchMpesa} className="btn-secondary btn-sm">Retry</button>
        </div>
      )
    }
    const rows: Array<{ label: string; value: React.ReactNode }> = [
      {
        label: 'Environment',
        value: mpesa.environment === 'production' ? 'Production' : 'Sandbox',
      },
      { label: 'Shortcode', value: mpesa.shortcode || 'Not set' },
      {
        label: 'API credentials',
        value: mpesa.credentialsConfigured ? 'Configured' : 'Missing (MPESA_CONSUMER_KEY / MPESA_CONSUMER_SECRET)',
      },
      { label: 'Passkey', value: mpesa.passkeyConfigured ? 'Configured' : 'Missing (MPESA_PASSKEY)' },
      { label: 'Callback URL', value: mpesa.callbackUrl || 'Not set' },
    ]
    return (
      <div className="space-y-6">
        <p className="text-sm text-gray-500">
          M-Pesa credentials are server configuration (environment variables), not stored per user.
          The table below is what the payment service is currently running with.
        </p>
        <dl className="divide-y divide-gray-100 border-y border-gray-100">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 py-3">
              <dt className="text-sm text-gray-500 sm:w-48 shrink-0">{row.label}</dt>
              <dd className="text-sm font-medium text-gray-900 break-all">{row.value}</dd>
            </div>
          ))}
        </dl>
        <button onClick={fetchMpesa} className="btn-secondary btn-sm">
          Refresh status
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="page-title">System Settings</h1>
        <p className="page-sub">Configure your WiFi billing system</p>
      </div>

      {/* Tabs */}
      <div className="card">
        <div className="border-b border-gray-200 overflow-x-auto">
          <nav className="flex px-5" aria-label="Settings sections">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap py-3.5 px-3 border-b-2 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'border-brand-600 text-brand-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                aria-current={activeTab === tab.id ? 'page' : undefined}
              >
                {tab.name}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6">
          {activeTab === 'branding' && renderBrandingSettings()}
          {activeTab === 'general' && renderGeneralSettings()}
          {activeTab === 'mpesa' && renderMpesaSettings()}
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
