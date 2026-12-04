import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { Search, Eye, CheckCircle, XCircle, Clock, X, MessageCircle, ShieldCheck } from 'lucide-react';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { getOfficialServiceCode } from '../../utils/serviceCodes';

const MySwal = withReactContent(Swal);

/* ─── Partner ID Service Code Map (Official Table) ─── */
const SERVICE_CODE_MAP = {
  ambulance:        'AMB',
  doctor:           'DRC',
  ecg:              'ECG',
  hospital:         'HOS',
  lab_technician:   'LAB',
  nursing:          'NUR',
  physiotherapy:    'PHY',
  caregiver:        'CGR',
  caretaker:        'CGR',
  workplace:        'WHS',
  employee:         'EHC',
  ayurveda:         'AYR',
  homeopathy:       'THE',
  unani:            'UNN',
  dietician:        'DTC',
  yoga:             'YOG',
  customer_english: 'CST',
  customer_telugu:  'CST',
};

/* ─── Generate a unique Partner ID ─── */
const generatePartnerId = async (formType, isAdditionalService = false) => {
  const baseCode = SERVICE_CODE_MAP[formType] || getOfficialServiceCode(formType) || 'PAR';
  const code = isAdditionalService ? `${baseCode}-X` : baseCode;
  let attempts = 0;
  while (attempts < 10) {
    const num = Math.floor(1000 + Math.random() * 9000); // 4-digit random
    const candidate = `${code}-${num}`;
    // Check if this ID already exists
    const { data } = await supabase
      .from('partner_applications')
      .select('id')
      .eq('partner_id', candidate)
      .maybeSingle();
    if (!data) return candidate; // unique!
    attempts++;
  }
  // Fallback: timestamp-based
  return `${code}-${Date.now().toString().slice(-4)}`;
};

const AdminPartners = () => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusTab, setStatusTab] = useState('pending'); // 'pending' or 'approved'
  const [selectedApp, setSelectedApp] = useState(null);

  useEffect(() => {
    fetchApplications();
  }, []);

  const fetchApplications = async () => {
    try {
      const { data, error } = await supabase
        .from('partner_applications')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const rows = data || [];

      // Auto-backfill missing service_partner_id for legacy multi-service Approved partners
      const updatedRows = await Promise.all(rows.map(async (app) => {
        if (app.status !== 'Approved') return app;
        const services = (app.form_type || '').split(',').map(s => s.trim()).filter(Boolean);
        const rawExtras = Array.isArray(app.form_data?._extra_services) ? app.form_data._extra_services : [];
        const hasMissingId = services.length > 1 && services.slice(1).some(svc => !rawExtras.find(e => e.form_type === svc && e.service_partner_id));
        const hasDuplicateExtras = rawExtras.length > new Set(rawExtras.map(e => e.form_type)).size;

        if (!hasMissingId && !hasDuplicateExtras) return app;

        const dedupedByType = {};
        for (const item of rawExtras) {
          if (item?.form_type) dedupedByType[item.form_type] = item;
        }
        const nextServiceIds = {
          ...(app.form_data?._service_ids || {}),
          ...(app.partner_id && services[0] ? { [services[0]]: app.partner_id } : {})
        };
        const nextExtras = [];
        for (const svc of services.slice(1)) {
          const existing = dedupedByType[svc] || { form_type: svc, form_data: {}, added_at: app.created_at };
          const svcId = existing.service_partner_id || await generatePartnerId(svc, true);
          nextServiceIds[svc] = svcId;
          nextExtras.push({ ...existing, service_partner_id: svcId });
        }

        const nextFormData = {
          ...(app.form_data || {}),
          _services: services,
          _service_ids: nextServiceIds,
          _extra_services: nextExtras
        };
        await supabase.from('partner_applications').update({ form_data: nextFormData }).eq('id', app.id);
        return { ...app, form_data: nextFormData };
      }));

      setApplications(updatedRows);
    } catch (err) {
      console.error("Error fetching applications:", err);
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (id, newStatus, showToast = true) => {
    try {
      const { error } = await supabase
        .from('partner_applications')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) throw error;
      
      setApplications(applications.map(app => 
        app.id === id ? { ...app, status: newStatus } : app
      ));

      if (showToast) {
        MySwal.fire({
          icon: 'success',
          title: 'Status Updated',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 3000
        });
      }
    } catch (err) {
      console.error("Error updating status:", err);
      MySwal.fire('Error', 'Failed to update status', 'error');
    }
  };

  const sendWhatsAppMessage = (app, initialPassword = '') => {
    const rawPhone = app.mobile_number || app.phone || app.phone_number || (app.form_data && (app.form_data.mobile || app.form_data.phone || app.form_data.mobile_number)) || '';
    let digits = String(rawPhone).replace(/\D/g, ''); // strip non-digits
    
    // Strip leading zeros (e.g., 07597901057 -> 7597901057)
    if (digits.startsWith('0')) {
      digits = digits.replace(/^0+/, '');
    }
    
    let finalPhone = digits;
    if (digits.length === 10) {
      finalPhone = `91${digits}`;
    } else if (digits.length === 12 && digits.startsWith('91')) {
      finalPhone = digits;
    }
    
    const partnerIdText = app.partner_id ? `\n\n* Your Partner ID: *${app.partner_id}*` : '';
    const emailText = app.email_address ? `\n* Login Email: *${app.email_address}*` : '';
    const passText = initialPassword ? `\n* Initial Password: *${initialPassword}*` : '';
    const fullName = app.full_name || (app.form_data && app.form_data.full_name) || 'Partner';
    const emailAddr = app.email_address || (app.form_data && app.form_data.email) || '';
    
    const message = encodeURIComponent(
      `Hello ${fullName},\n\n*Welcome to the AMPLR HEALTH family!*${partnerIdText}${emailText}${passText}\n\nYour application has been approved and your account has been created.\n\n*IMPORTANT ACTION REQUIRED:*\nWe have sent a verification link to your email address (${emailAddr}). Please click that link to activate your account first.\n\nAfter verifying your email, you can log in to your Partner Dashboard here:\nhttps://www.amplrhealth.com/partner-login\n\n(Note: You can change your password anytime after logging in from your Partner Profile.)\n\nRegards,\nAMPLR HEALTH Team`
    );
    
    const waUrl = `https://api.whatsapp.com/send?phone=${finalPhone}&text=${message}`;
    window.open(waUrl, '_blank');
  };

  const handleApprove = async (app) => {
    const existingEmail = (app.email_address || app.form_data?.email || app.form_data?.emailAddress || '').trim().toLowerCase();

    // Check if this is an "Add Service" request or matches an already-approved partner email
    const existingApproved = applications.find(a =>
      a.id !== app.id &&
      a.status === 'Approved' &&
      (
        (app.form_data?._target_partner_app_id && a.id === app.form_data._target_partner_app_id) ||
        (existingEmail && (a.email_address || '').trim().toLowerCase() === existingEmail)
      )
    );

    if (existingApproved) {
      const serviceLabel = app.form_type.replace(/_/g, ' ');
      const confirmAdd = await MySwal.fire({
        title: 'Add Service to Existing Partner?',
        html: `
          <p style="margin-bottom:8px;"><strong>${existingApproved.full_name}</strong> (${existingApproved.partner_id}) is already an approved partner with this email.</p>
          <p style="color:#475569;font-size:0.95rem;">Add <strong>${serviceLabel}</strong> to their existing Partner Profile? (No duplicate account will be created.)</p>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Yes, Add Service',
        cancelButtonText: 'Cancel',
        confirmButtonColor: '#10b981'
      });

      if (!confirmAdd.isConfirmed) return;

      try {
        const currentServices = (existingApproved.form_type || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);

        if (!currentServices.includes(app.form_type)) {
          currentServices.push(app.form_type);
        }

        const updatedFormType = currentServices.join(', ');
        const existingExtrasRaw = Array.isArray(existingApproved.form_data?._extra_services)
          ? existingApproved.form_data._extra_services
          : [];
        const previousSameService = existingExtrasRaw.find(e => e.form_type === app.form_type);
        const newServicePartnerId = previousSameService?.service_partner_id || await generatePartnerId(app.form_type, true);

        const existingExtras = existingExtrasRaw.filter(e => e.form_type !== app.form_type);
        const primaryService = currentServices[0] || existingApproved.form_type;
        const updatedServiceIds = {
          ...(existingApproved.form_data?._service_ids || {}),
          ...(existingApproved.partner_id ? { [primaryService]: existingApproved.partner_id } : {}),
          [app.form_type]: newServicePartnerId
        };

        const updatedFormData = {
          ...(existingApproved.form_data || {}),
          _services: currentServices,
          _service_ids: updatedServiceIds,
          _extra_services: [
            ...existingExtras,
            {
              form_type: app.form_type,
              service_partner_id: newServicePartnerId,
              form_data: app.form_data,
              added_at: new Date().toISOString()
            }
          ]
        };

        const { error: mergeErr } = await supabase
          .from('partner_applications')
          .update({
            form_type: updatedFormType,
            form_data: updatedFormData
          })
          .eq('id', existingApproved.id);

        if (mergeErr) throw mergeErr;

        // Remove the temporary pending request row so Partners Profile stays single-entry
        const { data: deletedRows, error: delErr } = await supabase
          .from('partner_applications')
          .delete()
          .eq('id', app.id)
          .select('id');

        if (delErr || !deletedRows || deletedRows.length === 0) {
          // Fallback if RLS blocks DELETE (PostgREST returns 0 rows with no error):
          // mark as Rejected with _merged_into so it never reappears as Pending
          const { error: fallbackErr } = await supabase
            .from('partner_applications')
            .update({
              status: 'Rejected',
              form_data: { ...(app.form_data || {}), _merged_into: existingApproved.partner_id }
            })
            .eq('id', app.id);
          if (fallbackErr) throw fallbackErr;
        }

        setApplications(prev =>
          prev
            .filter(a => a.id !== app.id)
            .map(a => a.id === existingApproved.id ? { ...a, form_type: updatedFormType, form_data: updatedFormData } : a)
        );

        MySwal.fire({
          title: 'Service Added! 🎉',
          html: `<p><strong>${serviceLabel}</strong> (ID: <strong style="color:#059669">${newServicePartnerId}</strong>) has been added to <strong>${existingApproved.full_name}</strong> (<strong>${existingApproved.partner_id}</strong>).</p>`,
          icon: 'success',
          confirmButtonColor: '#10b981'
        });
      } catch (err) {
        console.error('Error merging service:', err);
        MySwal.fire('Error', err.message || 'Failed to add service to existing partner.', 'error');
      }
      return;
    }

    const { value: formValues } = await MySwal.fire({
      title: 'Approve & Create Partner Account',
      html:
        `<div style="text-align:left; font-size:0.95rem;">` +
        `<p style="margin-bottom:12px; color:#475569;">Create login credentials for <strong>${app.full_name}</strong>:</p>` +
        `<label style="display:block;margin-bottom:4px;font-weight:600;color:#0f172a;">Partner Email Address *</label>` +
        `<input id="swal-email" type="email" class="swal2-input" value="${existingEmail}" readonly style="margin:0 0 15px 0;width:100%;box-sizing:border-box;background-color:#f1f5f9;color:#64748b;cursor:not-allowed;border-color:#cbd5e1;">` +
        `<label style="display:block;margin-bottom:4px;font-weight:600;color:#0f172a;">Initial Password *</label>` +
        `<input id="swal-pass" type="text" class="swal2-input" placeholder="e.g. Partner@123" value="Partner@123" style="margin:0 0 15px 0;width:100%;box-sizing:border-box;">` +
        `<p style="font-size:0.8rem;color:#64748b;margin:0;">The partner can change this password after logging in.</p>` +
        `</div>`,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Approve & Create Account',
      confirmButtonColor: '#10b981',
      preConfirm: () => {
        const emailVal = document.getElementById('swal-email').value.trim();
        const passVal = document.getElementById('swal-pass').value.trim();
        if (!emailVal) {
          Swal.showValidationMessage('Please enter a valid email address');
          return false;
        }
        if (!passVal || passVal.length < 6) {
          Swal.showValidationMessage('Password must be at least 6 characters');
          return false;
        }
        return { email: emailVal, password: passVal };
      }
    });

    if (!formValues) return;

    try {
      MySwal.fire({
        title: 'Creating Account...',
        text: 'Generating Partner ID & creating account in Supabase.',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
      });

      // 0. Block if email belongs to an existing Customer or Admin
      const { data: emailRoleData, error: emailRoleErr } = await supabase.rpc('check_email_role', {
        p_email: formValues.email.trim().toLowerCase()
      });
      if (!emailRoleErr && emailRoleData?.exists && (emailRoleData.role === 'user' || emailRoleData.role === 'admin')) {
        throw new Error(`This email is already registered as a ${emailRoleData.role === 'admin' ? 'Admin' : 'Customer'} account. One email cannot be used for both roles.`);
      }

      // 1. Generate unique Partner ID if not assigned
      let partnerId = app.partner_id;
      if (!partnerId) {
        partnerId = await generatePartnerId(app.form_type);
      }

      // 2. Create User in Supabase Auth via signUp
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: formValues.email.trim().toLowerCase(),
        password: formValues.password,
        options: {
          data: { full_name: app.full_name, role: 'partner' }
        }
      });

      if (signUpError) {
        throw signUpError;
      }
      if (signUpData?.user?.identities?.length === 0) {
        throw new Error('This email is already registered in Auth (likely as a Customer/Admin or existing account). Cannot create duplicate partner login.');
      }

      let userId = signUpData?.user?.id || app.user_id;

      // 3. Update partner_applications record in Supabase
      const updatePayload = {
        status: 'Approved',
        partner_id: partnerId,
        email_address: formValues.email
      };
      if (userId) updatePayload.user_id = userId;

      const { error: updateError } = await supabase
        .from('partner_applications')
        .update(updatePayload)
        .eq('id', app.id);

      if (updateError) throw updateError;

      // Update local state
      const updatedApp = { 
        ...app, 
        status: 'Approved', 
        partner_id: partnerId, 
        email_address: formValues.email, 
        user_id: userId 
      };

      setApplications(prev => prev.map(a => a.id === app.id ? updatedApp : a));

      MySwal.fire({
        title: `Partner Approved! 🎉`,
        html: 
          `<p style="margin-bottom:6px">Partner ID: <strong style="color:#10b981;font-size:1.1rem">${partnerId}</strong></p>` +
          `<p style="margin-bottom:6px">Email: <strong>${formValues.email}</strong></p>` +
          `<p style="margin-bottom:12px">Password: <strong>${formValues.password}</strong></p>` +
          `<p style="padding:10px;background:#fffbeb;border-radius:8px;color:#b45309;font-size:0.9rem">` +
          `⚠️ <strong>Email Verification Required!</strong> Supabase has sent a verification link to their email. They MUST click it before they can log in.</p>` +
          `<p style="padding:10px;background:#f0fdf4;border-radius:8px;color:#166534;font-size:0.9rem;margin-top:10px;">` +
          `✅ Account created! Send login credentials & instructions via WhatsApp now.</p>`,
        icon: 'success',
        showCancelButton: true,
        confirmButtonText: 'Send WhatsApp Credentials',
        cancelButtonText: 'Done',
        confirmButtonColor: '#25D366'
      }).then((waResult) => {
        if (waResult.isConfirmed) {
          sendWhatsAppMessage(updatedApp, formValues.password);
        }
      });

    } catch (err) {
      console.error("Error approving partner:", err);
      MySwal.fire('Error', err.message || 'Failed to approve partner', 'error');
    }
  };

  const viewDetails = (app) => {
    setSelectedApp(app);
  };

  const handleGenerateId = async (app) => {
    const result = await MySwal.fire({
      title: 'Generate Partner ID?',
      html: `<p>This will assign a new unique Partner ID to <strong>${app.full_name}</strong>.</p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Generate!',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#10b981'
    });
    if (!result.isConfirmed) return;

    try {
      const partnerId = await generatePartnerId(app.form_type);
      const { error } = await supabase
        .from('partner_applications')
        .update({ partner_id: partnerId })
        .eq('id', app.id);
      if (error) throw error;

      // Update local state
      setApplications(prev =>
        prev.map(a => a.id === app.id ? { ...a, partner_id: partnerId } : a)
      );
      // Also update selectedApp if it's open
      setSelectedApp(prev => prev && prev.id === app.id ? { ...prev, partner_id: partnerId } : prev);

      MySwal.fire({
        title: 'Partner ID Assigned! 🎉',
        html: `<p>Partner ID: <strong style="color:#10b981;font-size:1.2rem;letter-spacing:2px">${partnerId}</strong></p>`,
        icon: 'success',
        confirmButtonColor: '#10b981'
      });
    } catch (err) {
      console.error('Generate ID error:', err);
      MySwal.fire('Error', 'Failed to generate Partner ID. Please run the SQL command in Supabase first.', 'error');
    }
  };

  const filteredApps = applications.filter(app => {
    // Hide temporary add-service rows that were already merged into an existing partner
    if (app.form_data?._merged_into) return false;

    // Search filter
    const matchesSearch = app.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          app.mobile_number.includes(searchTerm) ||
                          app.form_type.toLowerCase().includes(searchTerm.toLowerCase());
    
    // Type filter
    const matchesType = typeFilter === 'all' || app.form_type.toLowerCase().includes(typeFilter.toLowerCase());
    
    // Status tab filter (Pending/Rejected goes to 'pending' tab, Approved goes to 'approved')
    const matchesStatus = statusTab === 'approved' 
      ? app.status === 'Approved' 
      : (app.status === 'Pending' || app.status === 'Rejected');

    return matchesSearch && matchesType && matchesStatus;
  });

  const getStatusBadge = (status) => {
    if (status === 'Approved') return <span className="adm-badge adm-badge--confirmed">Approved</span>;
    if (status === 'Rejected') return <span className="adm-badge adm-badge--cancelled">Rejected</span>;
    return <span className="adm-badge adm-badge--pending">Pending</span>;
  };

  if (loading) return <div style={{ padding: '2rem' }}>Loading partner applications...</div>;

  return (
    <div className="adm-page">
      <div className="adm-page-header" style={{ marginBottom: '1rem' }}>
        <div>
          <h1 className="adm-page-title">Partner Applications</h1>
          <p className="adm-page-sub">Review and manage partner onboarding requests.</p>
        </div>
      </div>

      {/* STATUS TABS */}
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid #cbd5e1', marginBottom: '1.5rem' }}>
        <button 
          onClick={() => setStatusTab('pending')}
          style={{ 
            background: 'none', border: 'none', padding: '0.75rem 1rem', cursor: 'pointer',
            fontSize: '1rem', fontWeight: 600, color: statusTab === 'pending' ? 'var(--primary)' : '#64748b',
            borderBottom: statusTab === 'pending' ? '2px solid var(--primary)' : '2px solid transparent',
            transition: 'all 0.2s'
          }}
        >
          Pending / Rejected
        </button>
        <button 
          onClick={() => setStatusTab('approved')}
          style={{ 
            background: 'none', border: 'none', padding: '0.75rem 1rem', cursor: 'pointer',
            fontSize: '1rem', fontWeight: 600, color: statusTab === 'approved' ? 'var(--primary)' : '#64748b',
            borderBottom: statusTab === 'approved' ? '2px solid var(--primary)' : '2px solid transparent',
            transition: 'all 0.2s'
          }}
        >
          Approved Partners
        </button>
      </div>

      <div className="adm-toolbar" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        <div className="adm-search-box" style={{ flex: '1', minWidth: '250px' }}>
          <Search size={18} className="adm-search-icon" />
          <input
            type="text"
            placeholder="Search by name or phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="adm-search-input"
            style={{ width: '100%' }}
          />
        </div>
        <div className="adm-filter-box" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'white', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0 1rem' }}>
          <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 500 }}>Filter by Service:</span>
          <select 
            value={typeFilter} 
            onChange={(e) => setTypeFilter(e.target.value)}
            style={{ border: 'none', background: 'transparent', padding: '0.65rem 0', outline: 'none', fontSize: '0.95rem', color: '#0f172a', cursor: 'pointer', minWidth: '150px' }}
          >
            <option value="all">All Applications</option>
            <option value="ambulance">Ambulance Services</option>
            <option value="doctor">Doctor</option>
            <option value="ecg">ECG Technician</option>
            <option value="hospital">Hospital Partnership</option>
            <option value="lab_technician">Lab Technician / Phlebotomist</option>
            <option value="nursing">Nursing Professional</option>
            <option value="physiotherapy">Physiotherapy</option>
            <option value="customer_english">Customer (English)</option>
            <option value="customer_telugu">Customer (Telugu)</option>
          </select>
        </div>
      </div>

      <div className="adm-table-container">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Applicant Name</th>
              <th>Phone Number</th>
              <th>Application Type</th>
              <th>Partner ID</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredApps.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>
                  No applications found.
                </td>
              </tr>
            ) : (
              filteredApps.map((app) => (
                <tr key={app.id}>
                  <td>{new Date(app.created_at).toLocaleDateString()}</td>
                  <td style={{ fontWeight: 500 }}>{app.full_name}</td>
                  <td>{app.mobile_number}</td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {app.form_type.split(',').map((s, idx) => (
                        <span
                          key={idx}
                          style={{
                            background: '#f1f5f9',
                            color: '#0f172a',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            textTransform: 'capitalize',
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          {s.trim().replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                    {app.form_data?._request_type === 'add_service' && (
                      <div style={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 600, marginTop: '4px' }}>
                        + Add Service to {app.form_data._target_partner_id}
                      </div>
                    )}
                  </td>
                  <td>
                    {(() => {
                      const extraIds = Array.isArray(app.form_data?._extra_services)
                        ? app.form_data._extra_services.map(e => e.service_partner_id).filter(Boolean)
                        : [];
                      const allIds = Array.from(new Set([app.partner_id, ...extraIds].filter(Boolean)));
                      if (allIds.length === 0) {
                        return <span style={{ color: '#94a3b8', fontSize: '0.82rem' }}>—</span>;
                      }
                      return (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {allIds.map((pid) => (
                            <span key={pid} style={{ background: '#ecfdf5', color: '#059669', padding: '3px 10px', borderRadius: '20px', fontWeight: 700, fontSize: '0.82rem', letterSpacing: '0.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <ShieldCheck size={12} />{pid}
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
                  <td>{getStatusBadge(app.status)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button 
                        onClick={() => viewDetails(app)}
                        className="adm-btn adm-btn--outline" 
                        title="View Details"
                        style={{ padding: '0.4rem' }}
                      >
                        <Eye size={16} />
                      </button>
                      
                      {app.status === 'Approved' ? (
                        <>
                          {/* Show Generate ID button only if no partner_id yet */}
                          {!app.partner_id && (
                            <button
                              onClick={() => handleGenerateId(app)}
                              className="adm-btn adm-btn--outline"
                              title="Generate Partner ID"
                              style={{ padding: '0.4rem 0.6rem', color: '#7c3aed', borderColor: '#7c3aed', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '3px' }}
                            >
                              <ShieldCheck size={14} /> ID
                            </button>
                          )}
                          <button 
                            onClick={() => sendWhatsAppMessage(app)}
                            className="adm-btn adm-btn--outline" 
                            title="Send WhatsApp"
                            style={{ padding: '0.4rem', color: '#25D366', borderColor: '#25D366' }}
                          >
                            <MessageCircle size={16} />
                          </button>
                        </>
                      ) : (
                        <button 
                          onClick={() => handleApprove(app)}
                          className="adm-btn adm-btn--outline" 
                          title="Approve (Verify Documents)"
                          style={{ padding: '0.4rem', color: '#10b981', borderColor: '#10b981' }}
                        >
                          <CheckCircle size={16} />
                        </button>
                      )}

                      {app.status !== 'Rejected' && (
                        <button 
                          onClick={() => updateStatus(app.id, 'Rejected')}
                          className="adm-btn adm-btn--outline" 
                          title="Reject"
                          style={{ padding: '0.4rem', color: '#ef4444', borderColor: '#ef4444' }}
                        >
                          <XCircle size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* DRAWER FOR DETAILS */}
      {selectedApp && (
        <div className="adm-drawer-backdrop" onClick={() => setSelectedApp(null)}>
          <div className="adm-drawer" onClick={e => e.stopPropagation()} style={{ width: '600px', maxWidth: '100vw' }}>
            <div className="adm-drawer-header">
              <h3>{selectedApp.full_name}'s Application</h3>
              <button className="adm-drawer-close" onClick={() => setSelectedApp(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="adm-drawer-content" style={{ padding: '20px' }}>
              <div style={{ marginBottom: '15px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                {selectedApp.form_type.split(',').map((s, idx) => (
                  <span key={idx} className="adm-badge adm-badge--pending" style={{ padding: '4px 12px', fontSize: '0.85rem', textTransform: 'capitalize' }}>
                    {s.trim().replace(/_/g, ' ')}
                  </span>
                ))}
                {(() => {
                  const extraIds = Array.isArray(selectedApp.form_data?._extra_services)
                    ? selectedApp.form_data._extra_services.map(e => e.service_partner_id).filter(Boolean)
                    : [];
                  const allIds = Array.from(new Set([selectedApp.partner_id, ...extraIds].filter(Boolean)));
                  return allIds.map((pid) => (
                    <span key={pid} style={{ background: '#ecfdf5', color: '#059669', padding: '4px 14px', borderRadius: '20px', fontWeight: 700, fontSize: '0.85rem', letterSpacing: '0.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', border: '1px solid #a7f3d0' }}>
                      <ShieldCheck size={13} /> Partner ID: {pid}
                    </span>
                  ));
                })()}
              </div>
              
              {Object.entries(selectedApp.form_data || {})
                .filter(([key]) => !key.startsWith('_'))
                .map(([key, value]) => (
                <div key={key} style={{ marginBottom: '15px', padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <strong style={{ display: 'block', fontSize: '0.85rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </strong>
                  <span style={{ color: '#0f172a', fontSize: '1rem', wordBreak: 'break-word', display: 'block' }}>
                    {Array.isArray(value)
                      ? value.map(v => (typeof v === 'object' && v !== null ? JSON.stringify(v) : v)).join(', ')
                      : (typeof value === 'object' && value !== null ? JSON.stringify(value) : (value || 'N/A'))}
                  </span>
                </div>
              ))}

              {Array.isArray(selectedApp.form_data?._extra_services) && selectedApp.form_data._extra_services.length > 0 && (() => {
                const uniqueExtras = Object.values(
                  selectedApp.form_data._extra_services.reduce((acc, item) => {
                    if (item?.form_type) acc[item.form_type] = item;
                    return acc;
                  }, {})
                );
                return (
                <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '2px dashed #cbd5e1' }}>
                  <h4 style={{ margin: '0 0 12px', fontSize: '0.95rem', color: '#0f766e', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Additional Approved Services ({uniqueExtras.length})
                  </h4>
                  {uniqueExtras.map((extra, idx) => (
                    <div key={idx} style={{ marginBottom: '16px', padding: '14px', background: '#f0fdf4', borderRadius: '10px', border: '1px solid #bbf7d0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', borderBottom: '1px solid #dcfce7', paddingBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <strong style={{ textTransform: 'capitalize', color: '#166534', fontSize: '0.95rem' }}>
                            {(extra.form_type || '').replace(/_/g, ' ')}
                          </strong>
                          {extra.service_partner_id && (
                            <span style={{ background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 700 }}>
                              {extra.service_partner_id}
                            </span>
                          )}
                        </div>
                        {extra.added_at && (
                          <span style={{ fontSize: '0.75rem', color: '#15803d' }}>
                            Added: {new Date(extra.added_at).toLocaleDateString('en-IN')}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'grid', gap: '8px' }}>
                        {Object.entries(extra.form_data || {})
                          .filter(([k]) => !k.startsWith('_'))
                          .map(([k, v]) => (
                            <div key={k} style={{ fontSize: '0.85rem' }}>
                              <span style={{ color: '#475569', fontWeight: 600, textTransform: 'capitalize' }}>
                                {k.replace(/([A-Z])/g, ' $1').trim()}:{' '}
                              </span>
                              <span style={{ color: '#0f172a' }}>
                                {Array.isArray(v) ? v.join(', ') : (v || 'N/A')}
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPartners;
