import React, { useState, useEffect } from 'react'
import { formatCurrency, formatDuration, isValidKenyanPhone } from '../utils/formatters'
import { publicAPI } from '../services/api'
import toast from 'react-hot-toast'
import { loadBrand } from '../lib/theme'
import type { Plan } from '../types'
import type { BrandConfig } from '../lib/theme'

const CustomerPortal: React.FC = () => {
  const [plans, setPlans] = useState<Plan[]>([])
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null)
  const [showPayment, setShowPayment] = useState(false)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [loading, setLoading] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null)
  const [connectionStatus, setConnectionStatus] = useState('disconnected')
  const [brand, setBrand] = useState<BrandConfig | null>(null)

  // Voucher redemption
  const [showVoucher, setShowVoucher] = useState(false)
  const [voucherCode, setVoucherCode] = useState('')
  const [voucherPhone, setVoucherPhone] = useState('')
  const [redeeming, setRedeeming] = useState(false)
  const [redeemSuccess, setRedeemSuccess] = useState(false)

  useEffect(() => {
    fetchPlans()
    loadBrand().then(setBrand)
  }, [])

  const fetchPlans = async () => {
    try {
      const response = await publicAPI.getPlans()
      if (response.success && response.data) {
        setPlans(response.data)
      }
    } catch (error) {
      toast.error('Failed to load plans')
    }
  }

  const handleSelectPlan = (plan: Plan) => {
    setSelectedPlan(plan)
    setShowPayment(true)
    setPaymentStatus(null)
  }

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!selectedPlan) return
    
    if (!isValidKenyanPhone(phoneNumber)) {
      toast.error('Please enter a valid Kenyan phone number')
      return
    }

    setLoading(true)

    try {
      const response = await publicAPI.makePayment({
        phone: phoneNumber,
        amount: selectedPlan.price,
        planId: selectedPlan.id
      })

      if (response.success && response.data) {
        setPaymentStatus('pending')
        toast.success('Payment request sent to your phone')
        
        pollPaymentStatus(response.data.checkoutRequestId)
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Payment failed')
      setLoading(false)
    }
  }

  const pollPaymentStatus = async (checkoutRequestId: string) => {
    const maxAttempts = 30
    let attempts = 0

    const poll = async () => {
      try {
        const response = await publicAPI.getPaymentStatus(checkoutRequestId)
        
        if (response.success && response.data) {
          const { status, sessionToken } = response.data
          
          if (status === 'completed') {
            setPaymentStatus('completed')
            setLoading(false)
            toast.success('Payment successful! You can now connect to the internet.')
            
            if (sessionToken) {
              setTimeout(() => {
                connectToInternet(sessionToken)
              }, 2000)
            }
          } else if (status === 'failed') {
            setPaymentStatus('failed')
            setLoading(false)
            toast.error('Payment failed. Please try again.')
          } else if (attempts < maxAttempts) {
            attempts++
            setTimeout(poll, 10000)
          } else {
            setPaymentStatus('timeout')
            setLoading(false)
            toast.error('Payment timeout. Please check your phone and try again.')
          }
        }
      } catch (error) {
        if (attempts < maxAttempts) {
          attempts++
          setTimeout(poll, 10000)
        } else {
          setLoading(false)
          toast.error('Unable to verify payment status')
        }
      }
    }

    poll()
  }

  const connectToInternet = async (sessionToken: string) => {
    try {
      const response = await publicAPI.connect({ sessionToken })
      
      if (response.success) {
        setPaymentStatus('connected')
        setConnectionStatus('connected')
        toast.success('Connected to internet successfully!')
        
        // Close payment modal after successful connection
        setTimeout(() => {
          setShowPayment(false)
          setSelectedPlan(null)
          setPhoneNumber('')
          setPaymentStatus(null)
        }, 3000)
      }
    } catch (error) {
      toast.error('Connection failed. Please contact support.')
    }
  }

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!isValidKenyanPhone(voucherPhone)) {
      toast.error('Please enter a valid Kenyan phone number')
      return
    }
    if (!voucherCode.trim()) {
      toast.error('Enter your voucher code')
      return
    }

    setRedeeming(true)
    try {
      const response = await publicAPI.redeemVoucher({
        code: voucherCode,
        phone: voucherPhone
      })

      if (response.success && response.data) {
        setRedeemSuccess(true)
        setConnectionStatus('connected')
        toast.success('Voucher redeemed! You are now connected.')
        setTimeout(() => {
          setShowVoucher(false)
          setRedeemSuccess(false)
          setVoucherCode('')
          setVoucherPhone('')
        }, 4000)
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Voucher redemption failed')
    } finally {
      setRedeeming(false)
    }
  }

  const PlanCard: React.FC<{ plan: Plan }> = ({ plan }) => (
    <div className="card p-6">
      <div className="text-center">
        <h3 className="text-lg font-semibold text-gray-900 mb-1">{plan.name}</h3>
        {plan.description && (
          <p className="text-sm text-gray-500 mb-3">{plan.description}</p>
        )}

        <div className="text-2xl font-semibold text-gray-900 mb-4">
          {formatCurrency(plan.price)}
          <span className="text-sm text-gray-500 font-normal">/{formatDuration(plan.duration)}</span>
        </div>

        <div className="text-sm text-gray-600 space-y-1 mb-6">
          <p>Speed: {plan.speedLimit}</p>
          <p>Data: {plan.dataLimit}</p>
          <p>Valid for {formatDuration(plan.duration)}</p>
        </div>

        <button
          onClick={() => handleSelectPlan(plan)}
          className="btn-primary w-full py-3"
        >
          Select Plan
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-semibold text-gray-900">{brand?.title || 'Qrouter'}</h1>
            {brand?.subtitle && (
              <p className="mt-1 text-sm text-gray-500">{brand.subtitle}</p>
            )}

            {/* Connection Status */}
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 text-sm text-gray-700">
              <span
                className={`w-2 h-2 rounded-full ${connectionStatus === 'connected' ? 'bg-emerald-500 pulse-dot' : 'bg-gray-400'}`}
                aria-hidden="true"
              ></span>
              {connectionStatus === 'connected' ? 'Connected to Internet' : 'Not Connected'}
            </div>
          </div>
        </div>
      </div>

      {/* Plans Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center mb-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Choose Your Internet Plan</h2>
          <p className="text-sm text-gray-500">Select a plan, pay via M-Pesa, and get instant internet access</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} />
          ))}
        </div>

        {/* Voucher redemption entry point */}
        <div className="mt-12 card p-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Have a voucher?</h3>
            <p className="text-sm text-gray-500">Enter your prepaid code to get instant access.</p>
          </div>
          <button onClick={() => setShowVoucher(true)} className="btn-primary">
            Redeem Voucher
          </button>
        </div>

        {/* How it works */}
        <div className="mt-12 card p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">How it works</h2>
          <ol className="text-sm text-gray-600 space-y-2 list-decimal pl-5">
            <li><span className="font-medium text-gray-900">Choose a plan.</span> Pick the package that suits you.</li>
            <li><span className="font-medium text-gray-900">Pay via M-Pesa.</span> Enter your phone number and approve the prompt.</li>
            <li><span className="font-medium text-gray-900">Auto connect.</span> Your session starts as soon as payment lands.</li>
            <li><span className="font-medium text-gray-900">Start browsing.</span> Redeem a voucher instead if you have one.</li>
          </ol>
        </div>
      </div>

      {/* Payment Modal */}
      {showPayment && selectedPlan && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Complete Payment</h2>
              <button
                onClick={() => setShowPayment(false)}
                className="btn-ghost"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            
            {paymentStatus === null && (
              <form onSubmit={handlePayment}>
                <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                  <h3 className="font-medium text-gray-900">{selectedPlan.name}</h3>
                  <p className="text-2xl font-semibold text-gray-900">{formatCurrency(selectedPlan.price)}</p>
                  <p className="text-sm text-gray-600">{formatDuration(selectedPlan.duration)} · {selectedPlan.dataLimit}</p>
                </div>
                
                <div className="mb-4">
                  <label htmlFor="mpesa-phone" className="label">
                    M-Pesa Phone Number
                  </label>
                  <input
                    id="mpesa-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="0712345678"
                    className="input"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Enter your M-Pesa registered phone number
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full py-3"
                >
                  {loading ? (
                    <>
                      <span className="loading-spinner"></span>
                      Processing...
                    </>
                  ) : (
                    `Pay ${formatCurrency(selectedPlan.price)}`
                  )}
                </button>
              </form>
            )}

            {paymentStatus === 'pending' && (
              <div className="text-center py-8">
                <div className="loading-spinner mx-auto mb-4"></div>
                <h3 className="text-lg font-medium mb-2">Payment Pending</h3>
                <p className="text-gray-600 mb-4">
                  Please check your phone and enter your M-Pesa PIN to complete the payment.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-left">
                  <p className="text-sm text-amber-800">
                    You will receive an M-Pesa prompt on {phoneNumber}
                  </p>
                </div>
              </div>
            )}

            {paymentStatus === 'completed' && (
              <div className="text-center py-8">
                <h3 className="text-lg font-medium mb-2">Payment successful</h3>
                <p className="text-gray-600">
                  Connecting you to the internet...
                </p>
              </div>
            )}

            {paymentStatus === 'connected' && (
              <div className="text-center py-8">
                <h3 className="text-lg font-medium mb-2">Connected</h3>
                <p className="text-gray-600">
                  You are now connected to the internet.
                </p>
              </div>
            )}

            {paymentStatus === 'failed' && (
              <div className="text-center py-8">
                <h3 className="text-lg font-medium mb-2">Payment failed</h3>
                <p className="text-gray-600 mb-4">
                  Your payment could not be processed. Please try again.
                </p>
                <button
                  onClick={() => setPaymentStatus(null)}
                  className="btn-primary"
                >
                  Try Again
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Voucher Redemption Modal */}
      {showVoucher && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">Redeem Voucher</h2>
              <button
                onClick={() => { setShowVoucher(false); setRedeemSuccess(false) }}
                className="btn-ghost"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {!redeemSuccess ? (
              <form onSubmit={handleRedeemVoucher}>
                <div className="mb-4 p-3 bg-gray-50 border border-gray-100 rounded-lg">
                  <p className="text-sm text-gray-600">
                    Enter the code printed on your voucher card. Access starts immediately after redemption.
                  </p>
                </div>

                <div className="mb-4">
                  <label htmlFor="voucher-code" className="label">Voucher Code</label>
                  <input
                    id="voucher-code"
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX-XXXX"
                    className="input font-mono text-center uppercase"
                    required
                    autoFocus
                  />
                </div>

                <div className="mb-4">
                  <label htmlFor="voucher-phone" className="label">Phone Number</label>
                  <input
                    id="voucher-phone"
                    type="tel"
                    value={voucherPhone}
                    onChange={(e) => setVoucherPhone(e.target.value)}
                    placeholder="0712345678"
                    className="input"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">Used to identify your access session</p>
                </div>

                <button
                  type="submit"
                  disabled={redeeming}
                  className="btn-primary w-full py-3"
                >
                  {redeeming ? (
                    <>
                      <span className="loading-spinner"></span>
                      Redeeming...
                    </>
                  ) : (
                    'Redeem & Connect'
                  )}
                </button>
              </form>
            ) : (
              <div className="text-center py-8">
                <h3 className="text-lg font-medium text-gray-900 mb-2">Voucher redeemed</h3>
                <p className="text-gray-600">You are now connected to the internet.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-gray-800 text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="text-lg font-semibold mb-2">{brand?.title || 'Qrouter'}</div>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-sm text-gray-400">
              {brand?.supportPhone && (
                <a href={`tel:${brand.supportPhone.replace(/\s+/g, '')}`} className="hover:text-white">
                  Support: {brand.supportPhone}
                </a>
              )}
              {brand?.supportEmail && (
                <a href={`mailto:${brand.supportEmail}`} className="hover:text-white">
                  {brand.supportEmail}
                </a>
              )}
              {!brand?.supportPhone && !brand?.supportEmail && (
                <span>Support contact not configured</span>
              )}
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default CustomerPortal