import React, { useState, useEffect } from 'react';
import { X, ShoppingCart, Trash2, ChevronRight, CheckCircle, Loader2, Download, Shield } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { supabase } from '../lib/supabase';
import { generateBillPDF } from '../utils/billGenerator';
import './CartDrawer.css';

const CartDrawer = () => {
  const { cart, removeFromCart, clearCart, cartTotal, discountAmount, activeDiscount, appliedPromo, setAppliedPromo, globalDiscount, grandTotal, isCartOpen, setIsCartOpen } = useCart();

  const [formData, setFormData] = useState(() => {
    const saved = sessionStorage.getItem('amplr_checkout_form');
    if (saved) return JSON.parse(saved);
    return { name: '', phone: '', email: '', city: '', area: '', location: '', pincode: '' };
  });

  // Save formData to sessionStorage when it changes
  React.useEffect(() => {
    sessionStorage.setItem('amplr_checkout_form', JSON.stringify(formData));
  }, [formData]);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [bookingFor, setBookingFor] = useState('self');
  const [lastBill, setLastBill] = useState(null);

  const buildBillSnapshot = (orderId, paymentMode, userObj) => {
    const selectedMember = bookingFor !== 'self'
      ? familyMembers.find(m => String(m.id) === String(bookingFor))
      : null;
    const bookedForLabel = selectedMember
      ? `${selectedMember.name} (${selectedMember.relationship})`
      : 'Self';
    const fullAddress = [formData.location, formData.area, formData.city, formData.pincode]
      .filter(Boolean)
      .join(', ');

    return {
      billNo: `AMPLR/${new Date().getFullYear().toString().slice(-2)}-${(new Date().getFullYear() + 1).toString().slice(-2)}/${String(Date.now()).slice(-6)}`,
      orderId: orderId || `ORD-${String(Date.now()).slice(-8)}`,
      bookingDate: new Date().toISOString(),
      customerName: formData.name || 'Customer',
      customerPhone: formData.phone || '',
      customerEmail: formData.email || '',
      bookedFor: bookedForLabel,
      address: fullAddress,
      uhid: userObj?.id ? `AMP-${userObj.id.slice(0, 8).toUpperCase()}` : 'AMPLR-GUEST',
      paymentMode: paymentMode || 'Online (Cashfree)',
      items: cart.items.map(i => ({ ...i })),
      subtotal: cartTotal,
      discountAmount,
      discountLabel: activeDiscount?.code || (activeDiscount ? 'AUTO' : ''),
      grandTotal
    };
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    setPromoError('');
    try {
      const { data, error } = await supabase.from('promo_codes')
        .select('*')
        .eq('code', promoInput.trim().toUpperCase())
        .eq('is_active', true)
        .single();

      if (error || !data) {
        setPromoError('Invalid or expired promo code.');
      } else {
        setAppliedPromo(data);
        setPromoInput('');
      }
    } catch (err) {
      setPromoError('Failed to apply promo code.');
    } finally {
      setPromoLoading(false);
    }
  };

  // Auto-fill user data if logged in
  React.useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase.from('users').select('*').eq('id', user.id).single();
        if (profile) {
          setFormData(prev => ({
            ...prev,
            name: prev.name || profile.full_name || '',
            phone: prev.phone || profile.phone || '',
            email: prev.email || profile.email || user.email || '',
            city: prev.city || profile.city || '',
            area: prev.area || profile.area || '',
            location: prev.location || profile.location || profile.landmark || '',
            pincode: prev.pincode || profile.pincode || ''
          }));
        }
        const { data: familyData } = await supabase.from('family_members').select('*').eq('user_id', user.id);
        if (familyData) {
          setFamilyMembers(familyData);
        }
      }
    };
    if (isCartOpen && isCheckingOut) {
      fetchUser();
    }
  }, [isCartOpen, isCheckingOut]);

  // ─── Mobile detection ────────────────────────────────────────────────────────
  const isMobileDevice = () =>
    /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    window.innerWidth <= 768;

  // ─── Handle return from Cashfree after mobile (_self) redirect ──────────────
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const returnedOrderId = urlParams.get('order_id');
    const pendingBooking = sessionStorage.getItem('amplr_pending_booking');
    const pendingBillRaw = sessionStorage.getItem('amplr_pending_bill');

    if (returnedOrderId && pendingBooking) {
      // Clean the URL immediately to prevent duplicate processing on refresh
      window.history.replaceState({}, document.title, window.location.pathname);
      sessionStorage.removeItem('amplr_pending_booking');
      sessionStorage.removeItem('amplr_pending_bill');

      const saveBookingAfterRedirect = async () => {
        try {
          const bookingsToInsert = JSON.parse(pendingBooking);
          const { error: insertError } = await supabase.from('bookings').insert(bookingsToInsert);
          if (!insertError) {
            let billSnapshot = null;
            if (pendingBillRaw) {
              try {
                billSnapshot = { ...JSON.parse(pendingBillRaw), orderId: returnedOrderId };
              } catch (e) {
                console.warn('Pending bill parse note:', e);
              }
            }
            if (billSnapshot) {
              setLastBill(billSnapshot);
              generateBillPDF(billSnapshot);
            }
            clearCart();
            setIsCartOpen(true);
            setIsCheckingOut(true);
            setSuccess(true);
          } else {
            console.error('Error saving booking after redirect:', insertError);
          }
        } catch (e) {
          console.error('Error parsing pending booking:', e);
        }
      };
      saveBookingAfterRedirect();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isCartOpen) return null;


  const handleClose = () => {
    setIsCartOpen(false);
    setTimeout(() => {
      setIsCheckingOut(false);
      setSuccess(false);
      setError('');
    }, 300);
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.phone || !formData.city) {
      setError('Please fill in all fields.');
      return;
    }
    if (isSubmitting) return; // prevent double-click

    // Double-check profile is complete (location, landmark, pincode)
    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (currentUser) {
      const { data: profile } = await supabase.from('users').select('location, landmark, pincode').eq('id', currentUser.id).single();
      const missing = !profile?.location?.trim() || !profile?.landmark?.trim() || !profile?.pincode?.trim();
      if (missing) {
        setError('Please complete your profile (Location, Landmark & Pincode) before booking.');
        return;
      }
    }

    setIsSubmitting(true);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const mobile = isMobileDevice();

      const payableAmount = Number(Number(grandTotal || 0).toFixed(2));
      if (payableAmount < 1) {
        throw new Error('Order amount must be at least ₹1 to proceed with online payment.');
      }

      if (typeof window.Cashfree !== 'function') {
        throw new Error('Payment gateway SDK failed to load. Please check your internet connection or disable ad-blockers and try again.');
      }

      const cleanPhone = String(formData.phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number for payment.');
      }

      // 1. Create Cashfree Order via backend proxy
      //    Pass return_path so mobile redirect lands back on the same page
      const endpoint = import.meta.env.PROD ? '/api/create-cashfree-order.php' : '/api/create-cashfree-order';
      const orderResponse = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_amount: payableAmount,
          customer_id: user ? user.id : undefined,
          customer_name: formData.name,
          customer_email: formData.email || 'customer@example.com',
          customer_phone: cleanPhone,
          return_path: window.location.pathname.substring(1)
        })
      });
      const rawOrderText = await orderResponse.text();
      let orderData = {};
      try {
        orderData = rawOrderText ? JSON.parse(rawOrderText) : {};
      } catch {
        throw new Error(`Payment server returned an invalid response (HTTP ${orderResponse.status}).`);
      }

      if (!orderResponse.ok || !orderData.payment_session_id) {
        console.error('Cashfree order creation error:', orderData);
        throw new Error(orderData.message || orderData.error || 'Failed to initiate payment. Please try again.');
      }

      // 2. Initialise Cashfree JS SDK (CDN v3)
      const cashfree = window.Cashfree({ mode: 'production' });

      if (mobile) {
        // ── MOBILE: full-page redirect (_self) ──────────────────────────────
        // Persist booking data in sessionStorage BEFORE leaving the page.
        // The useEffect above will read this when Cashfree redirects back.
        const bookingsToInsert = cart.items.map(item => ({
          user_id: user ? user.id : null,
          family_member_id: bookingFor !== 'self' ? bookingFor : null,
          service_id: item.type === 'service' ? item.id : (item.serviceId || item.service_id),
          sub_service_id: item.type === 'sub_service' ? item.id : null,
          customer_name: formData.name,
          customer_phone: formData.phone,
          booking_date: new Date().toISOString(),
          amount: item.price,
          status: 'pending'
        }));
        sessionStorage.setItem('amplr_pending_booking', JSON.stringify(bookingsToInsert));
        sessionStorage.setItem('amplr_pending_bill', JSON.stringify(buildBillSnapshot(orderData.order_id, 'Online (Cashfree)', user)));

        // Redirect full-page to Cashfree — browser navigates away from this app
        cashfree.checkout({
          paymentSessionId: orderData.payment_session_id,
          redirectTarget: '_self'
        });
        // Execution does NOT continue here; browser navigates away
        return;
      }

      // ── DESKTOP: popup modal (_modal) ────────────────────────────────────
      const checkoutResult = await cashfree.checkout({
        paymentSessionId: orderData.payment_session_id,
        redirectTarget: '_modal'
      });

      if (checkoutResult?.error) {
        throw new Error(checkoutResult.error.message || 'Payment failed or was cancelled.');
      }
      if (!checkoutResult?.paymentDetails && !checkoutResult?.redirect) {
        throw new Error('Payment was cancelled before completion.');
      }

      // Desktop modal flow: payment is complete, save booking now
      const bookingsToInsert = cart.items.map(item => ({
        user_id: user ? user.id : null,
        family_member_id: bookingFor !== 'self' ? bookingFor : null,
        service_id: item.type === 'service' ? item.id : (item.serviceId || item.service_id),
        sub_service_id: item.type === 'sub_service' ? item.id : null,
        customer_name: formData.name,
        customer_phone: formData.phone,
        booking_date: new Date().toISOString(),
        amount: item.price,
        status: 'pending'
      }));

      const { error: insertError } = await supabase.from('bookings').insert(bookingsToInsert);
      if (insertError) {
        console.error('Supabase insert error:', insertError);
        throw new Error(insertError.message || 'Payment successful, but failed to save booking.');
      }

      const billSnapshot = buildBillSnapshot(orderData.order_id, 'Online (Cashfree)', user);
      setLastBill(billSnapshot);
      setSuccess(true);
      generateBillPDF(billSnapshot);

    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── TEST MODE: Skip Payment ──────────────────────────────────────────────────
  const handleSkipPayment = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.phone || !formData.city) {
      setError('Please fill in all fields.');
      return;
    }
    if (isSubmitting) return;

    setIsSubmitting(true);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();

      const bookingsToInsert = cart.items.map(item => ({
        user_id: user ? user.id : null,
        family_member_id: bookingFor !== 'self' ? bookingFor : null,
        service_id: item.type === 'service' ? item.id : (item.serviceId || item.service_id),
        sub_service_id: item.type === 'sub_service' ? item.id : null,
        customer_name: formData.name,
        customer_phone: formData.phone,
        booking_date: new Date().toISOString(),
        amount: item.price,
        status: 'pending'
      }));

      const { error: insertError } = await supabase.from('bookings').insert(bookingsToInsert);
      if (insertError) throw new Error(insertError.message || 'Failed to save booking.');

      const billSnapshot = buildBillSnapshot(`TEST-${String(Date.now()).slice(-6)}`, 'Test Mode', user);
      setLastBill(billSnapshot);
      setSuccess(true);
      generateBillPDF(billSnapshot);
    } catch (err) {
      setError(err.message || 'Failed to skip payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const generatePDF = () => {
    if (lastBill) {
      generateBillPDF(lastBill);
    } else {
      generateBillPDF(buildBillSnapshot(`ORD-${String(Date.now()).slice(-6)}`, 'Online Payment', null));
    }
  };

  return (
    <>
      <div className="cart-drawer-overlay" onClick={handleClose}></div>
      <div className={`cart-drawer ${isCartOpen ? 'open' : ''}`}>
        <div className="cart-drawer-header">
          <div>
            <ShoppingCart size={20} />
            <h2>Your Booking Cart</h2>
          </div>
          <button className="cart-drawer-close" onClick={handleClose} aria-label="Close cart">
            <X size={24} />
          </button>
        </div>

        <div className="cart-drawer-body" id="order-summary-content">
          {/* Always show Logo in PDF view or Checkout view */}
          {(isCheckingOut || success) && (
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <img src="/amplr-logo.jpeg" alt="AMPLR Health Logo" style={{ height: '50px', objectFit: 'contain' }} />
              <h3 style={{ margin: '0.5rem 0 0', color: '#c1121f', fontSize: '1.1rem', letterSpacing: '2px', textTransform: 'uppercase' }}>
                Order Summary
              </h3>
            </div>
          )}

          {success ? (
            <div className="cart-success" style={{ textAlign: 'left', padding: '0.5rem 0' }}>
              <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                <CheckCircle size={52} color="#16a34a" style={{ marginBottom: '0.5rem' }} />
                <h3 style={{ margin: '0 0 0.25rem' }}>Booking Successful!</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: '#64748b' }}>Your service has been booked and your bill is ready below.</p>
              </div>

              {lastBill && (
                <div style={{ width: '100%', boxSizing: 'border-box', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '14px', marginBottom: '1rem', fontSize: '0.78rem', color: '#0f172a', boxShadow: '0 2px 6px rgba(15,23,42,0.05)' }}>
                  <div style={{ textAlign: 'center', borderBottom: '1.5px solid #0f172a', paddingBottom: '10px', marginBottom: '10px' }}>
                    <img src="/amplr-logo.jpeg" alt="AMPLR" style={{ width: '38px', height: '38px', objectFit: 'contain', borderRadius: '6px', border: '1px solid #e2e8f0', marginBottom: '4px' }} />
                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0f172a', letterSpacing: '0.4px' }}>AMPLR HEALTH SERVICES</div>
                    <div style={{ fontSize: '0.72rem', color: '#c1121f', fontStyle: 'italic', fontWeight: 600 }}>Bill of Supply</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', padding: '4px 8px', background: '#f8fafc', borderRadius: '6px', fontSize: '0.72rem', color: '#334155' }}>
                      <span><strong>Bill:</strong> {lastBill.billNo}</span>
                      <span><strong>Date:</strong> {new Date(lastBill.bookingDate).toLocaleDateString('en-IN')}</span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px 10px', marginBottom: '10px', fontSize: '0.75rem', textAlign: 'left' }}>
                    <div><strong>Name:</strong> {lastBill.customerName}</div>
                    <div><strong>Booked For:</strong> {lastBill.bookedFor}</div>
                    <div><strong>Phone:</strong> {lastBill.customerPhone}</div>
                    <div><strong>Payment:</strong> {lastBill.paymentMode}</div>
                    <div style={{ gridColumn: '1 / -1' }}><strong>Address:</strong> {lastBill.address || '—'}</div>
                  </div>

                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem', marginBottom: '8px' }}>
                    <thead>
                      <tr style={{ borderTop: '1px solid #0f172a', borderBottom: '1px solid #0f172a', background: '#f8fafc' }}>
                        <th style={{ textAlign: 'left', padding: '4px' }}>Service</th>
                        <th style={{ textAlign: 'right', padding: '4px' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(lastBill.items || []).map((item, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '4px' }}>{item.parentServiceTitle ? `${item.parentServiceTitle} - ${item.title}` : item.title}</td>
                          <td style={{ textAlign: 'right', padding: '4px', fontWeight: 600 }}>₹{Number(item.price || 0).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {Number(lastBill.discountAmount) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#16a34a', marginBottom: '3px' }}>
                      <span>Discount {lastBill.discountLabel ? `(${lastBill.discountLabel})` : ''}</span>
                      <span>- ₹{Number(lastBill.discountAmount).toFixed(2)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '0.88rem', borderTop: '1px dashed #cbd5e1', paddingTop: '6px' }}>
                    <span>Bill Amount</span>
                    <span style={{ color: '#c1121f' }}>₹{Number(lastBill.grandTotal || 0).toFixed(2)}</span>
                  </div>
                </div>
              )}

              <button
                onClick={generatePDF}
                className="btn-secondary"
                style={{ marginTop: '0.5rem', width: '100%', display: 'flex', gap: '8px', justifyContent: 'center', color: '#0f172a' }}
              >
                <Download size={18} /> Download Bill (PDF)
              </button>

              <button
                className="btn-primary"
                onClick={() => {
                  clearCart();
                  handleClose();
                }}
                style={{ marginTop: '0.75rem', width: '100%' }}
              >
                Done
              </button>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="cart-empty">
              <ShoppingCart size={48} color="#cbd5e1" style={{ marginBottom: '1rem' }} />
              <p>Your cart is empty.</p>
              <button className="btn-secondary" onClick={handleClose}>Browse Services</button>
            </div>
          ) : (
            <div className="cart-items-container">
              <ul className="cart-items-list" style={{ marginBottom: '1.5rem' }}>
                {cart.items.map((item, idx) => (
                  <li key={item.id + '-' + idx} className="cart-item">
                    <div className="cart-item-details">
                      {item.parentServiceTitle && (
                        <span className="cart-item-parent">{item.parentServiceTitle}</span>
                      )}
                      <h4>{item.title}</h4>
                      <span className="cart-item-price">₹{item.price}</span>
                    </div>
                    {!isCheckingOut && (
                      <button
                        className="cart-item-remove"
                        onClick={() => removeFromCart(item.id)}
                        aria-label="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>

              {/* Order Summary Breakdown */}
              <div style={{ background: '#fff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', marginBottom: '1.5rem' }}>
                <h4 style={{ margin: '0 0 1rem', fontSize: '1rem', color: '#0f172a' }}>Bill Details</h4>

                {/* Promo Code Section */}
                {!isCheckingOut && (
                  <div style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px dashed #cbd5e1' }}>
                    {activeDiscount ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f0fdf4', padding: '10px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
                        <div>
                          <span style={{ fontWeight: 600, color: '#166534', display: 'block' }}>{activeDiscount.code || 'GLOBAL DISCOUNT'} Applied</span>
                          <span style={{ fontSize: '0.8rem', color: '#15803d' }}>
                            {activeDiscount.discount_type === 'percentage' ? `${activeDiscount.discount_amount}% off` : `₹${activeDiscount.discount_amount} off`}
                          </span>
                        </div>
                        {appliedPromo && (
                          <button
                            onClick={() => setAppliedPromo(null)}
                            style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: '0.85rem' }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ) : (
                      <div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="text"
                            placeholder="Enter Promo Code"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value)}
                            style={{ flex: 1, padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem' }}
                            disabled={promoLoading}
                          />
                          <button
                            onClick={handleApplyPromo}
                            disabled={promoLoading || !promoInput.trim()}
                            style={{ padding: '8px 16px', background: 'var(--brand-primary)', color: 'white', border: 'none', borderRadius: '6px', cursor: promoInput.trim() && !promoLoading ? 'pointer' : 'not-allowed', opacity: promoInput.trim() && !promoLoading ? 1 : 0.7 }}
                          >
                            {promoLoading ? '...' : 'Apply'}
                          </button>
                        </div>
                        {promoError && <div style={{ color: '#dc2626', fontSize: '0.8rem', marginTop: '4px' }}>{promoError}</div>}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem', color: '#64748b' }}>
                  <span>Subtotal</span>
                  <span>₹{cartTotal.toFixed(2)}</span>
                </div>

                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem', color: '#16a34a', fontWeight: 600 }}>
                    <span>Discount</span>
                    <span>- ₹{discountAmount.toFixed(2)}</span>
                  </div>
                )}


                <div style={{ display: 'flex', justifyContent: 'space-between', margin: '1rem 0 0', paddingTop: '1rem', borderTop: '1px dashed #cbd5e1', fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                  <span>Grand Total</span>
                  <span style={{ color: '#c1121f' }}>₹{grandTotal.toFixed(2)}</span>
                </div>
                <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.75rem', color: '#94a3b8' }}>
                  <ShoppingCart size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                  Secure 256-bit SSL Encryption
                </div>
              </div>

              {isCheckingOut && (
                <div className="cart-checkout-form" data-html2canvas-ignore="true">
                  <h3 style={{ margin: '0 0 1rem', fontSize: '1rem' }}>Service Location Details</h3>
                  {error && <div className="form-error">{error}</div>}

                  {familyMembers.length > 0 && (
                    <div className="form-group" style={{ marginBottom: '15px' }}>
                      <label>Who is this booking for?</label>
                      <select
                        className="form-input"
                        style={{ textAlign: 'left', paddingLeft: '14px' }}
                        value={bookingFor}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBookingFor(val);
                          if (val === 'self') {
                            supabase.auth.getUser().then(({ data: { user } }) => {
                              if (user) {
                                supabase.from('users').select('*').eq('id', user.id).single().then(({ data: profile }) => {
                                  if (profile) setFormData(prev => ({
                                    ...prev,
                                    name: profile.full_name || '',
                                    phone: profile.phone || '',
                                    email: profile.email || user.email || '',
                                    city: profile.city || '',
                                    area: profile.area || '',
                                    location: profile.location || profile.landmark || '',
                                    pincode: profile.pincode || ''
                                  }));
                                });
                              }
                            });
                          } else {
                            const member = familyMembers.find(m => m.id === val);
                            if (member) {
                              setFormData(prev => ({
                                ...prev,
                                name: member.name,
                                phone: member.phone || prev.phone,
                                email: member.email || prev.email,
                                location: member.location || prev.location,
                                area: member.area || prev.area,
                                city: member.city || prev.city,
                                pincode: member.pincode || prev.pincode
                              }));
                            }
                          }
                        }}
                      >
                        <option value="self">Myself</option>
                        {familyMembers.map(member => (
                          <option key={member.id} value={member.id}>{member.name} ({member.relationship})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <form id="cart-checkout-form" onSubmit={handleCheckout}>
                    <div className="form-group">
                      <label>Full Name *</label>
                      <input
                        type="text"
                        className="form-input"
                        value={formData.name}
                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                        required
                        disabled={isSubmitting}
                      />
                    </div>
                    <div className="form-row-2">
                      <div className="form-group">
                        <label>Phone Number *</label>
                        <input
                          type="tel"
                          className="form-input"
                          style={{ textAlign: 'left', paddingLeft: '14px' }}
                          value={formData.phone}
                          onChange={e => setFormData({ ...formData, phone: e.target.value })}
                          required
                          disabled={isSubmitting}
                        />
                      </div>
                      <div className="form-group">
                        <label>Email Address</label>
                        <input
                          type="email"
                          className="form-input"
                          style={{ textAlign: 'left', paddingLeft: '14px' }}
                          value={formData.email}
                          onChange={e => setFormData({ ...formData, email: e.target.value })}
                          disabled={isSubmitting}
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Location (House No, Street, Landmark) *</label>
                      <input
                        type="text"
                        className="form-input"
                        value={formData.location}
                        onChange={e => setFormData({ ...formData, location: e.target.value })}
                        required
                        disabled={isSubmitting}
                        placeholder="e.g. Flat 401, Galaxy Apts, Near Mall"
                      />
                    </div>
                    <div className="form-row-3">
                      <div className="form-group">
                        <label>Area / Locality *</label>
                        <input
                          type="text"
                          className="form-input"
                          style={{ textAlign: 'left', paddingLeft: '14px' }}
                          value={formData.area}
                          onChange={e => setFormData({ ...formData, area: e.target.value })}
                          required
                          disabled={isSubmitting}
                        />
                      </div>
                      <div className="form-group">
                        <label>City *</label>
                        <input
                          type="text"
                          className="form-input"
                          style={{ textAlign: 'left', paddingLeft: '14px' }}
                          value={formData.city}
                          onChange={e => setFormData({ ...formData, city: e.target.value })}
                          required
                          disabled={isSubmitting}
                        />
                      </div>
                      <div className="form-group">
                        <label>Pincode *</label>
                        <input
                          type="text"
                          className="form-input"
                          style={{ textAlign: 'left', paddingLeft: '14px' }}
                          value={formData.pincode}
                          onChange={e => setFormData({ ...formData, pincode: e.target.value })}
                          required
                          disabled={isSubmitting}
                        />
                      </div>
                    </div>
                  </form>

                  {/* ── Dummy Order Summary (Requested by Client) ── */}
                  <div className="cart-order-summary">
                    <h4 className="summary-title">ORDER SUMMARY</h4>

                    <div className="summary-items">
                      <div className="summary-item">
                        <div className="summary-item-info">
                          <span className="summary-item-name">Sample Collection Service</span>
                          <span className="summary-item-qty">x 1</span>
                        </div>
                        <span className="summary-item-price">₹499.00</span>
                      </div>
                    </div>

                    <div className="summary-breakdown">
                      <div className="summary-row">
                        <span>Item Total</span>
                        <span>₹499.00</span>
                      </div>
                    </div>

                    <div className="summary-total">
                      <span>Grand Total</span>
                      <span>₹499.00</span>
                    </div>

                    <div className="summary-secure-badge">
                      <Shield size={14} />
                      <span>Secure 256-bit SSL Encryption</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {cart.items.length > 0 && !success && (
          <div className="cart-drawer-footer" data-html2canvas-ignore="true">
            {!isCheckingOut ? (
              <button className="cart-drawer-checkout-btn" onClick={() => setIsCheckingOut(true)}>
                Proceed to Checkout <ChevronRight size={18} />
              </button>
            ) : (
              <div className="checkout-footer-actions">
                <div className="checkout-footer-row">
                  <button
                    className="btn-back"
                    onClick={() => setIsCheckingOut(false)}
                    disabled={isSubmitting}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    form="cart-checkout-form"
                    className="btn-confirm"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? <><Loader2 size={18} className="spinner" /> Booking...</> : 'Confirm Booking'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleSkipPayment}
                  className="btn-skip-payment"
                  disabled={isSubmitting}
                >
                  Skip Payment (Test Mode)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};

export default CartDrawer;
