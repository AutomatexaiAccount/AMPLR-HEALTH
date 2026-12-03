import html2pdf from 'html2pdf.js';

const formatBillDate = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleDateString('en-IN');
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}-${month}-${year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
};

const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildBarcodeBars = (seedText) => {
  const str = String(seedText || 'AMPLRHEALTH001');
  let bars = '';
  for (let i = 0; i < 42; i++) {
    const code = str.charCodeAt(i % str.length);
    const width = ((code + i) % 3) + 1;
    const gap = ((code * (i + 1)) % 2) + 1;
    bars += `<span style="display:inline-block;height:28px;width:${width}px;background:#111827;margin-right:${gap}px;"></span>`;
  }
  return bars;
};

/**
 * Generates and downloads an AMPLR Health Services "Bill of Supply" PDF
 * modeled after the PatientReceiptNew reference layout.
 */
export const generateBillPDF = async (billData = {}) => {
  const {
    billNo = `AMPLR/${new Date().getFullYear().toString().slice(-2)}-${(new Date().getFullYear() + 1).toString().slice(-2)}/${String(Date.now()).slice(-6)}`,
    orderId = `ORD-${String(Date.now()).slice(-8)}`,
    bookingDate = new Date().toISOString(),
    customerName = 'Customer',
    customerPhone = '',
    customerEmail = '',
    bookedFor = 'Self',
    address = '',
    uhid = 'AMPLR-GUEST',
    paymentMode = 'Online Payment',
    items = [],
    subtotal = 0,
    discountAmount = 0,
    discountLabel = '',
    grandTotal = 0
  } = billData;

  const formattedDate = formatBillDate(bookingDate);
  const printedAt = formatBillDate(new Date());
  const logoUrl = `${window.location.origin}/amplr-logo.jpeg`;

  const safeItems = items.length > 0
    ? items
    : [{ title: 'Healthcare Service', price: grandTotal || subtotal || 0, id: 'SVC-01' }];

  const computedSubtotal = Number(subtotal || safeItems.reduce((s, item) => s + Number(item.price || 0), 0));
  const computedDiscount = Number(discountAmount || 0);
  const computedTotal = Number(grandTotal !== undefined && grandTotal !== null ? grandTotal : Math.max(0, computedSubtotal - computedDiscount));

  const rowsHtml = safeItems.map((item, idx) => {
    const rawCode = String(item.id || idx + 1).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || `00${idx + 1}`;
    const serviceCode = `AMP${rawCode}`;
    const fullTitle = item.parentServiceTitle
      ? `${item.parentServiceTitle} - ${item.title}`
      : (item.title || 'Healthcare Service');
    const itemPrice = Number(item.price || 0).toFixed(2);

    return `
      <tr>
        <td style="padding:5px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;">${idx + 1}</td>
        <td style="padding:5px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;font-family:monospace;">${escapeHtml(serviceCode)}</td>
        <td style="padding:5px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;font-weight:500;">${escapeHtml(fullTitle.toUpperCase())}</td>
        <td style="padding:5px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;white-space:nowrap;">${escapeHtml(formattedDate)}</td>
        <td style="padding:5px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;text-align:center;">999316</td>
        <td style="padding:5px 4px;border-bottom:1px solid #e5e7eb;vertical-align:top;text-align:right;font-weight:600;">${itemPrice}</td>
      </tr>
    `;
  }).join('');

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.background = '#ffffff';
  container.style.zIndex = '-1';

  container.innerHTML = `
    <div id="amplr-bill-sheet" style="position:relative;width:794px;padding:24px 32px 18px;box-sizing:border-box;font-family:'Segoe UI',Arial,Helvetica,sans-serif;color:#111827;background:#ffffff;font-size:11px;line-height:1.4;">
      
      <!-- Faint Background Watermark -->
      <div style="position:absolute;top:290px;left:50%;transform:translateX(-50%) rotate(-18deg);width:320px;height:320px;border:12px solid rgba(15,23,42,0.04);border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;pointer-events:none;z-index:0;">
        <div style="font-size:24px;font-weight:800;letter-spacing:3px;color:rgba(15,23,42,0.045);text-transform:uppercase;">
          AMPLR HEALTH<br/>ASSURED CARE
        </div>
      </div>

      <div style="position:relative;z-index:1;">
        <!-- Top Brand Header -->
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="${logoUrl}" alt="AMPLR Health Logo" crossorigin="anonymous" style="height:54px;width:54px;object-fit:contain;border-radius:6px;border:1px solid #e2e8f0;" />
            <div>
              <div style="font-size:18px;font-weight:800;color:#0f172a;letter-spacing:0.6px;">AMPLR HEALTH SERVICES</div>
              <div style="font-size:10.5px;color:#c1121f;font-style:italic;font-weight:600;">Brings Hospital Care to Your Home</div>
              <div style="font-size:9.5px;color:#475569;margin-top:2px;">24/7 Helpline: +91 7997888448 | Email: amplrhealth@gmail.com | Web: www.amplrhealth.com</div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:14px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.8px;">Bill of Supply</div>
            <div style="font-size:9.5px;color:#475569;margin-top:2px;">Home Healthcare Receipt</div>
          </div>
        </div>

        <!-- Two-Column Patient & Bill Info -->
        <table style="width:100%;border-collapse:collapse;font-size:10.5px;margin-bottom:8px;">
          <tr>
            <td style="width:52%;vertical-align:top;padding-right:14px;">
              <table style="width:100%;border-collapse:collapse;">
                <tr><td style="width:105px;font-weight:700;padding:2px 0;">Name</td><td style="padding:2px 0;">${escapeHtml(customerName)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Booked For</td><td style="padding:2px 0;">${escapeHtml(bookedFor)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Contact No</td><td style="padding:2px 0;">${escapeHtml(customerPhone || '—')}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;vertical-align:top;">Address</td><td style="padding:2px 0;">${escapeHtml(address || '—')}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Customer ID</td><td style="padding:2px 0;font-family:monospace;">${escapeHtml(uhid)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Home Visit</td><td style="padding:2px 0;">Yes</td></tr>
              </table>
            </td>
            <td style="width:48%;vertical-align:top;">
              <table style="width:100%;border-collapse:collapse;">
                <tr><td style="width:110px;font-weight:700;padding:2px 0;">Bill No</td><td style="padding:2px 0;font-weight:600;">${escapeHtml(billNo)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Booking Date</td><td style="padding:2px 0;">${escapeHtml(formattedDate)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Payment Mode</td><td style="padding:2px 0;">${escapeHtml(paymentMode)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Order Ref No</td><td style="padding:2px 0;font-family:monospace;">${escapeHtml(orderId)}</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Service Provider</td><td style="padding:2px 0;">AMPLR HEALTH SERVICES</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Center Ph. No</td><td style="padding:2px 0;">+91 7997888448</td></tr>
                <tr><td style="font-weight:700;padding:2px 0;">Email</td><td style="padding:2px 0;">${escapeHtml(customerEmail || 'amplrhealth@gmail.com')}</td></tr>
              </table>
            </td>
          </tr>
        </table>

        <!-- Barcode Strip -->
        <div style="margin:6px 0 10px 0;display:flex;align-items:center;gap:12px;">
          <div style="display:inline-flex;align-items:center;padding:2px 0;">
            ${buildBarcodeBars(billNo)}
          </div>
          <span style="font-family:monospace;font-size:9.5px;color:#475569;">${escapeHtml(billNo)}</span>
        </div>

        <!-- Services Table -->
        <table style="width:100%;border-collapse:collapse;font-size:10.5px;margin-top:4px;">
          <thead>
            <tr style="border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;background:#f8fafc;">
              <th style="text-align:left;padding:6px 4px;width:28px;">#</th>
              <th style="text-align:left;padding:6px 4px;width:95px;">Service Code</th>
              <th style="text-align:left;padding:6px 4px;">Service Name</th>
              <th style="text-align:left;padding:6px 4px;width:130px;">Scheduled / Date</th>
              <th style="text-align:center;padding:6px 4px;width:70px;">SAC Code</th>
              <th style="text-align:right;padding:6px 4px;width:75px;">Total (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <!-- Totals & Authorized Signature -->
        <div style="border-top:1.5px solid #111827;margin-top:2px;padding-top:8px;">
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            ${computedDiscount > 0 ? `
              <tr>
                <td style="text-align:right;padding:2px 4px;color:#475569;">Subtotal :</td>
                <td style="width:90px;text-align:right;padding:2px 4px;">₹${computedSubtotal.toFixed(2)}</td>
              </tr>
              <tr>
                <td style="text-align:right;padding:2px 4px;color:#15803d;">Discount ${discountLabel ? `(${escapeHtml(discountLabel)})` : ''} :</td>
                <td style="width:90px;text-align:right;padding:2px 4px;color:#15803d;">- ₹${computedDiscount.toFixed(2)}</td>
              </tr>
            ` : ''}
            <tr>
              <td style="text-align:right;padding:4px 4px;font-weight:800;font-size:12px;">Bill Amount :</td>
              <td style="width:90px;text-align:right;padding:4px 4px;font-weight:800;font-size:12px;">₹${computedTotal.toFixed(2)}</td>
            </tr>
          </table>
          <div style="border-top:1.5px solid #111827;margin-top:8px;padding-top:18px;text-align:right;font-weight:700;font-size:10.5px;">
            Authorized Signature : ________________________
          </div>
        </div>

        <!-- Portal & Support Info -->
        <div style="margin-top:10px;font-size:10px;line-height:1.5;color:#1e293b;">
          <div>You can view your bookings &amp; download receipts anytime at <strong>'WWW.AMPLRHEALTH.COM'</strong> from your Customer Profile.</div>
          <div>For any query, kindly get in touch with us on <strong>amplrhealth@gmail.com</strong> or call our 24/7 Helpline on <strong>+91 7997888448</strong>.</div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:8px;">
            Thank you for choosing AMPLR Health — Trusted Healthcare at Your Doorstep
          </div>
        </div>

        <!-- Terms & Conditions -->
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid #cbd5e1;font-size:8.5px;line-height:1.45;color:#334155;">
          <div style="font-weight:700;font-size:9px;margin-bottom:4px;color:#0f172a;">TERMS AND CONDITIONS GOVERNING THIS SERVICE RECEIPT</div>
          <div>1. AMPLR Health Services facilitates and coordinates home healthcare services through verified healthcare professionals and partner providers.</div>
          <div>2. This is a computer-generated Bill of Supply / Service Receipt and does not require a physical signature.</div>
          <div>3. Service scheduling, clinical suitability, and arrival timings depend on location, traffic, and provider availability.</div>
          <div>4. For diagnostic sample collections, laboratory reports are provided for the referring physician's clinical correlation only.</div>
          <div>5. Cancellations and refunds are governed by the AMPLR Health Cancellation &amp; Refund Policy available on www.amplrhealth.com.</div>
          <div>6. AMPLR Health Services does not replace emergency hospital care. In a medical emergency, please visit the nearest hospital immediately.</div>
        </div>

        <!-- Bottom Brand Footer -->
        <div style="margin-top:22px;padding-top:8px;border-top:1px solid #cbd5e1;">
          <div style="display:flex;justify-content:space-between;font-size:9px;color:#475569;margin-bottom:4px;">
            <span>Printed on: ${escapeHtml(printedAt)}</span>
            <span>Page 1 of 1</span>
          </div>
          <div style="font-size:13px;font-weight:800;color:#0f766e;">AMPLR Health Services</div>
          <div style="font-size:9.5px;color:#334155;margin-top:2px;">
            Phone: +91 7997888448 &nbsp;|&nbsp; Website: www.amplrhealth.com &nbsp;|&nbsp; Email: amplrhealth@gmail.com
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(container);

  try {
    // Wait briefly for the logo image to finish loading before rendering PDF
    const img = container.querySelector('img');
    if (img && !img.complete) {
      await new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
        setTimeout(resolve, 1500);
      });
    }

    const opt = {
      margin: [0.2, 0.2, 0.2, 0.2],
      filename: `AMPLR_Health_Bill_${String(billNo).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
    };

    const targetEl = container.querySelector('#amplr-bill-sheet');
    await html2pdf().set(opt).from(targetEl).save();
  } finally {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
};

