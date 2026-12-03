import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { supabase } from '../lib/supabase';
import { partnerFormsData } from '../data/partnerForms';
import './DynamicFormModal.css';

const MySwal = withReactContent(Swal);

const DynamicFormModal = ({ isOpen, onClose, formKey }) => {
  const [formData, setFormData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      // Load saved data when modal opens
      if (formKey) {
        const savedData = localStorage.getItem(`partnerForm_${formKey}`);
        if (savedData) {
          try {
            setFormData(JSON.parse(savedData));
          } catch (e) {
            setFormData({});
          }
        }
      }
    } else {
      document.body.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [isOpen, formKey]);

  if (!isOpen || !formKey || !partnerFormsData[formKey]) return null;

  const formSchema = partnerFormsData[formKey];

  const handleInputChange = (e, field) => {
    const { name, value, type, checked } = e.target;
    let newFormData = { ...formData };

    if (type === 'checkbox') {
      if (field.options && field.options.length > 1) {
        // Multi-select checkbox
        const currentVals = newFormData[name] || [];
        if (checked) {
          newFormData[name] = [...currentVals, value];
        } else {
          newFormData[name] = currentVals.filter(v => v !== value);
        }
      } else {
        // Single boolean checkbox (like declaration)
        newFormData[name] = checked;
      }
    } else {
      newFormData[name] = value;
    }

    setFormData(newFormData);
    // Save to localStorage immediately
    localStorage.setItem(`partnerForm_${formKey}`, JSON.stringify(newFormData));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // 1. Extract common fields for easy filtering
      const fullName = formData.providerName || formData.hospitalName || formData.patientName || formData.contactPerson || formData.fullName || formData.name || "Unknown";
      const mobileNumber = formData.mobile || formData.phone || "Unknown";
      const emailAddress = (formData.email || formData.emailAddress || formData.email_address || "").trim().toLowerCase();
      let payloadFormData = { ...formData };

      const isPartnerForm = formKey !== 'customer_telugu' && formKey !== 'customer_english';

      // 2. Enforce 1-Email-1-Role & Multi-Service Partner Check for Partner Forms
      if (isPartnerForm && emailAddress) {
        let emailInfo = null;
        const { data: rpcData, error: rpcErr } = await supabase.rpc('check_email_role', { p_email: emailAddress });

        if (!rpcErr && rpcData) {
          emailInfo = rpcData;
        } else {
          // Fallback check on partner_applications if RPC is not yet deployed
          const { data: existingApps } = await supabase
            .from('partner_applications')
            .select('id, partner_id, full_name, form_type, status')
            .ilike('email_address', emailAddress);

          const approvedApp = existingApps?.find(a => a.status === 'Approved');
          const pendingApp = existingApps?.find(a => a.status === 'Pending');
          if (approvedApp) {
            emailInfo = {
              exists: true,
              role: 'partner',
              partner_id: approvedApp.partner_id,
              partner_app_id: approvedApp.id,
              existing_services: approvedApp.form_type
            };
          } else if (pendingApp) {
            emailInfo = { exists: true, role: 'pending_partner' };
          }
        }

        if (emailInfo?.exists) {
          if (emailInfo.role === 'user' || emailInfo.role === 'admin') {
            setIsSubmitting(false);
            await MySwal.fire({
              icon: 'error',
              title: 'Email Already Registered',
              text: `This email (${emailAddress}) is already registered as a ${emailInfo.role === 'admin' ? 'Admin' : 'Customer'} account. Please use a different email address for a Partner account.`,
              confirmButtonColor: 'var(--primary)'
            });
            return;
          }

          if (emailInfo.role === 'pending_partner') {
            setIsSubmitting(false);
            await MySwal.fire({
              icon: 'info',
              title: 'Application Already Pending',
              text: `An application with ${emailAddress} is already pending Admin approval. Please wait for review or use a different email address.`,
              confirmButtonColor: 'var(--primary)'
            });
            return;
          }

          if (emailInfo.role === 'partner') {
            const existingList = (emailInfo.existing_services || '')
              .split(',')
              .map(s => s.trim().toLowerCase())
              .filter(Boolean);

            if (existingList.includes(formKey.toLowerCase())) {
              setIsSubmitting(false);
              await MySwal.fire({
                icon: 'info',
                title: 'Already Registered for This Service',
                text: `You are already an approved partner (${emailInfo.partner_id || ''}) for this service. Please log in to your Partner Portal.`,
                confirmButtonColor: 'var(--primary)'
              });
              return;
            }

            setIsSubmitting(false);
            const choice = await MySwal.fire({
              icon: 'question',
              title: 'Email Already Registered as Partner',
              html: `
                <p style="margin-bottom:10px;">This email is already an approved partner (<strong>${emailInfo.partner_id || 'Existing Partner'}</strong>).</p>
                <p style="font-size:0.92rem;color:#475569;">How would you like to proceed?</p>
              `,
              showDenyButton: true,
              showCancelButton: true,
              confirmButtonText: 'Add Service to Existing Partner',
              denyButtonText: 'Use New Email (Separate Account)',
              cancelButtonText: 'Cancel',
              confirmButtonColor: '#10b981',
              denyButtonColor: '#2563eb'
            });

            if (choice.isConfirmed) {
              setIsSubmitting(true);
              payloadFormData = {
                ...formData,
                _request_type: 'add_service',
                _target_partner_app_id: emailInfo.partner_app_id,
                _target_partner_id: emailInfo.partner_id
              };
            } else if (choice.isDenied) {
              await MySwal.fire({
                icon: 'info',
                title: 'Use a New Email',
                text: 'Please change the Email ID field in the form to a new email address to create a separate Partner account.',
                confirmButtonColor: 'var(--primary)'
              });
              return;
            } else {
              return;
            }
          }
        }
      }

      // 3. Save to Supabase
      const { error } = await supabase
        .from('partner_applications')
        .insert([
          {
            form_type: formKey,
            full_name: fullName,
            mobile_number: mobileNumber,
            email_address: emailAddress,
            form_data: payloadFormData
          }
        ]);

      if (error) throw error;

      if (payloadFormData._request_type === 'add_service') {
        MySwal.fire({
          icon: 'success',
          title: 'Add Service Request Submitted!',
          html: `<p>Your request to add <strong>${formKey.replace(/_/g, ' ')}</strong> to your existing Partner Profile (<strong>${payloadFormData._target_partner_id}</strong>) has been sent to Admin for approval.</p>`,
          confirmButtonColor: 'var(--primary)',
          width: '500px'
        });
      } else {
        MySwal.fire({
          icon: 'success',
          title: 'Application Submitted!',
          html: '<p>Thank you. Our team will review your application and contact you soon.</p><p style="margin-top: 12px; padding: 10px; background: #f0fdf4; border-radius: 8px; color: #15803d; font-size: 0.95rem;">✅ <strong>Once approved</strong>, you will receive your unique <strong>Partner ID</strong>, dashboard instructions, and a confirmation message via WhatsApp.</p><p style="margin-top: 15px; color: var(--primary); font-weight: 500;">Please send your relevant documents (ID proof, certificates, etc.) via WhatsApp to <b>7997888448</b> or email to <b><a href="mailto:amplrhealth@gmail.com?subject=Document%20Submission&body=Hi%20AMPLR%20Health%20Team,%0D%0A%0D%0APlease%20find%20my%20documents%20attached." style="color: inherit; text-decoration: underline;">amplrhealth@gmail.com</a></b> for verification.</p>',
          confirmButtonColor: 'var(--primary)',
          width: '500px'
        });
      }

      setFormData({});
      localStorage.removeItem(`partnerForm_${formKey}`);
      onClose();

    } catch (error) {
      console.error("Submit error: ", error);
      MySwal.fire({
        icon: 'error',
        title: 'Submission Failed',
        text: 'There was an error submitting your application. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="partner-modal-overlay" onClick={onClose}>
      <div className="partner-modal-container" onClick={e => e.stopPropagation()}>

        <div className="partner-modal-header">
          <div>
            <h3 className="partner-modal-title">{formSchema.title}</h3>
            <p className="partner-modal-desc">{formSchema.description}</p>
          </div>
          <button className="partner-modal-close" onClick={onClose}>
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="partner-modal-content">
          {formSchema.fields.map((field, index) => (
            <div key={index} className="partner-form-group">
              <label className="partner-form-label">
                {field.label}
                {field.required && <span className="partner-form-required">*</span>}
              </label>

              {/* Text, Email, Tel, Date, Time */}
              {['text', 'email', 'tel', 'date', 'time', 'number'].includes(field.type) && (
                <input
                  type={field.type}
                  name={field.name}
                  className="partner-form-input"
                  required={field.required}
                  value={formData[field.name] || ''}
                  onChange={(e) => handleInputChange(e, field)}
                />
              )}

              {/* Textarea */}
              {field.type === 'textarea' && (
                <textarea
                  name={field.name}
                  className="partner-form-textarea"
                  required={field.required}
                  value={formData[field.name] || ''}
                  onChange={(e) => handleInputChange(e, field)}
                />
              )}

              {/* Radio */}
              {field.type === 'radio' && (
                <div className="partner-form-radio-group">
                  {field.options.map((opt, i) => (
                    <label key={i} className="partner-form-option">
                      <input
                        type="radio"
                        name={field.name}
                        value={opt}
                        required={field.required}
                        checked={formData[field.name] === opt}
                        onChange={(e) => handleInputChange(e, field)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              {/* Checkbox (Single or Multi) */}
              {field.type === 'checkbox' && (
                <div className="partner-form-checkbox-group">
                  {field.options.map((opt, i) => {
                    const isMulti = field.options.length > 1;
                    const isChecked = isMulti
                      ? (formData[field.name] || []).includes(opt)
                      : !!formData[field.name];

                    return (
                      <label key={i} className="partner-form-option">
                        <input
                          type="checkbox"
                          name={field.name}
                          value={opt}
                          required={field.required && (!isMulti || (formData[field.name] || []).length === 0)}
                          checked={isChecked}
                          onChange={(e) => handleInputChange(e, field)}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {field.type === 'document_notice' && (
                <div style={{ background: '#f0f9ff', padding: '1rem', borderRadius: '8px', border: '1px solid #bae6fd', marginBottom: '0.5rem' }}>
                  <p style={{ margin: 0, color: '#0369a1', fontSize: '0.95rem' }}>{field.text}</p>
                  <p style={{ margin: '8px 0 0', color: '#0c4a6e', fontSize: '0.9rem', fontWeight: 600 }}>
                    Please email these documents to <a href="mailto:amplrhealth@gmail.com?subject=Document%20Submission&body=Hi%20AMPLR%20Health%20Team,%0D%0A%0D%0APlease%20find%20my%20documents%20attached." style={{ color: 'var(--primary)' }}>amplrhealth@gmail.com</a> or WhatsApp to <a href="https://wa.me/917997888448" target="_blank" style={{ color: 'var(--primary)' }}>7997888448</a> after submitting this form.
                  </p>
                </div>
              )}
            </div>
          ))}

          <div className="partner-modal-footer">
            <button type="button" className="partner-btn-cancel" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="partner-btn-submit" disabled={isSubmitting}>
              {isSubmitting ? <span className="spinner"></span> : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DynamicFormModal;
