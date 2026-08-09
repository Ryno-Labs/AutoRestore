const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const BUILD_CONFIG = window.AUTO_RESTORE_CONFIG || {};

const DEMO_CONFIG = {
  location: { id: 'gt01', slug: 'georgetown-toyota', name: 'Georgetown Toyota' },
  routes: [
    { issue_key: 'interior_upholstery', issue_label: 'Interior/Upholstery Repair', vendor_id: 'interior_vendor', vendor_slug: 'rapid-interior', vendor_name: 'Rapid Interior Recon', help: 'Seats, leather, vinyl, trim, carpet and headliners' },
    { issue_key: 'wheel', issue_label: 'Wheel Repair', vendor_id: 'wheel_vendor', vendor_slug: 'austin-wheel', vendor_name: 'Austin Wheel Repair', help: 'Curb rash, scrapes and cosmetic wheel damage' },
    { issue_key: 'dent', issue_label: 'Dent Repair', vendor_id: 'dent_vendor', vendor_slug: 'dent-pro', vendor_name: 'Dent Pro', help: 'Dings and paintless dent repair' },
    { issue_key: 'paint_bumper', issue_label: 'Paint/Bumper Repair', vendor_id: 'paint_vendor', vendor_slug: 'precision-paint-bumper', vendor_name: 'Precision Paint & Bumper', help: 'Paint damage, bumper scuffs and scrapes' },
    { issue_key: 'windshield', issue_label: 'Windshield Repair', vendor_id: 'glass_vendor', vendor_slug: 'lone-star-glass', vendor_name: 'Lone Star Auto Glass', help: 'Windshield chips, cracks and glass issues' },
    { issue_key: 'key', issue_label: 'Key Issue', vendor_id: 'key_vendor', vendor_slug: 'texas-auto-key', vendor_name: 'Texas Auto Key', help: 'Keys, remotes and key-related issues' }
  ]
};

const state = {
  config: DEMO_CONFIG,
  selectedRoute: null,
  requester: null,
  returnMethod: 'text',
  images: {},
  vendor: { slug: null, pin: sessionStorage.getItem('vendorPin') || '', name: '', status: 'open', requests: [] },
  endpoint: localStorage.getItem('appsScriptEndpoint') || BUILD_CONFIG.appsScriptUrl || '',
  dealerSlug: new URLSearchParams(location.search).get('dealer') || BUILD_CONFIG.dealerSlug || 'georgetown-toyota',
  history: []
};

function esc(v='') { return String(v).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function money(v) { const n = Number(v); return Number.isFinite(n) ? `$${n.toFixed(2)}` : ''; }
function compactDate(v) { if (!v) return ''; const d = new Date(v); return d.toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }
function endpoint() { return state.endpoint.trim(); }
function endpointReady() { return /^https:\/\/script\.google\.com\/macros\/s\//.test(endpoint()); }
function toast(message) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className='toast'; document.body.appendChild(el); }
  el.textContent = message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'), 2200);
}
function showPublicNav(show=true) { $('#publicNav').classList.toggle('hidden', !show); }
function setPublicNav(active) {
  $('#navRequest').classList.toggle('active', active==='request');
  $('#navQuotes').classList.toggle('active', active==='quotes');
}
function resetHistory() { state.history=[]; updateBack(); }
function pushHistory(fn) { state.history.push(fn); updateBack(); }
function updateBack() { $('#backButton').classList.toggle('hidden', state.history.length===0); }
function setupVisible() {
  const force = new URLSearchParams(location.search).get('setup') === '1';
  $('#settingsButton').classList.toggle('hidden', endpointReady() && !force);
}

function jsonp(params, timeout=10000) {
  return new Promise((resolve, reject) => {
    if (!endpointReady()) return reject(new Error('Apps Script not connected'));
    const cb = `__ar_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    const timer = setTimeout(() => cleanup(new Error('Request timed out')), timeout);
    const cleanup = (err, value) => { clearTimeout(timer); delete window[cb]; script.remove(); err ? reject(err) : resolve(value); };
    window[cb] = value => cleanup(null, value);
    const qs = new URLSearchParams({...params, callback:cb, _:Date.now()});
    script.src = `${endpoint()}?${qs.toString()}`;
    script.onerror = () => cleanup(new Error('Unable to reach Apps Script'));
    document.body.appendChild(script);
  });
}
function mutation(fields) {
  if (!endpointReady()) return false;
  const form = document.createElement('form');
  form.method='POST'; form.action=endpoint(); form.target='mutationFrame'; form.style.display='none';
  Object.entries(fields).forEach(([name,value]) => { const input=document.createElement('input'); input.type='hidden'; input.name=name; input.value=value ?? ''; form.appendChild(input); });
  document.body.appendChild(form); form.submit(); setTimeout(()=>form.remove(),1800); return true;
}

async function loadConfig() {
  if (!endpointReady()) { state.config=DEMO_CONFIG; setupVisible(); return; }
  try {
    const data = await jsonp({action:'config', dealer:state.dealerSlug});
    if (!data.ok) throw new Error(data.error || 'Location not found');
    const help = Object.fromEntries(DEMO_CONFIG.routes.map(r=>[r.issue_key,r.help]));
    state.config = {...data, routes:(data.routes||[]).map(r=>({...r,help:help[r.issue_key]||'Repair request'}))};
  } catch (err) {
    console.warn(err); state.config=DEMO_CONFIG; toast('Using demo configuration');
  }
  setupVisible();
}

function home() {
  showPublicNav(true); setPublicNav('request'); resetHistory();
  state.selectedRoute=null; state.requester=null; state.images={};
  const cfg=state.config;
  app.innerHTML = `
    <section class="screen-header">
      <div class="eyebrow">Service Drive</div>
      <h1>What needs repair?</h1>
      <div class="screen-meta">${esc(cfg.location.name)}</div>
      <p class="subtitle">Choose the issue. Auto Restore sends the request to the recon company this location already uses.</p>
    </section>
    ${endpointReady() ? '' : '<div class="status-banner demo">Demo mode. Add the Apps Script URL in Setup to make requests live.</div>'}
    <section class="panel">
      <div class="issue-grid">
        ${cfg.routes.map((r,i)=>`<button class="issue-card" data-issue="${esc(r.issue_key)}"><span class="issue-number">${String(i+1).padStart(2,'0')}</span><div><strong>${esc(r.issue_label)}</strong><p>${esc(r.help)}</p></div></button>`).join('')}
      </div>
    </section>`;
  app.querySelectorAll('[data-issue]').forEach(btn=>btn.onclick=()=>selectIssue(btn.dataset.issue));
}

function selectIssue(key) {
  state.selectedRoute=state.config.routes.find(r=>r.issue_key===key);
  pushHistory(home); showPublicNav(false);
  app.innerHTML = `<section class="glass-panel">
    <div class="stage-title"><div><div class="eyebrow">${esc(state.selectedRoute.issue_label)}</div><h1>Who is requesting?</h1><p class="subtitle">Choose who should receive the quote.</p></div></div>
    <div class="choice-grid">
      <button class="choice-card" data-requester="customer"><span class="issue-number">Customer</span><div><strong>Customer request</strong><p>The quote returns directly to the customer's mobile number.</p></div></button>
      <button class="choice-card" data-requester="advisor"><span class="issue-number">Advisor</span><div><strong>Advisor request</strong><p>The advisor receives the quote by text or email.</p></div></button>
    </div>
  </section>`;
  app.querySelectorAll('[data-requester]').forEach(btn=>btn.onclick=()=>requestForm(btn.dataset.requester));
}

function requestForm(type) {
  state.requester=type; state.returnMethod='text'; state.images={};
  const advisor=type==='advisor';
  pushHistory(()=>selectIssue(state.selectedRoute.issue_key)); showPublicNav(false);
  app.innerHTML=`<section class="glass-panel">
    <div class="stage-title"><div><div class="eyebrow">Quote Request</div><h2>${advisor?'Service advisor':'Customer'}</h2><p class="subtitle">${esc(state.selectedRoute.issue_label)} · ${esc(state.config.location.name)}</p></div></div>
    <form id="requestForm" novalidate>
      <div class="form-grid">
        <div class="divider-title">Reference</div>
        ${advisor?`<div class="field"><label class="field-label">Advisor Name *</label><input class="input" name="advisor_name" autocomplete="name" required placeholder="Mike Johnson"></div>`:''}
        <div class="field"><label class="field-label">Customer First Name *</label><input class="input" name="customer_name" autocomplete="given-name" required placeholder="Robert"></div>
        ${advisor?`<div class="field"><label class="field-label">RO #</label><input class="input" name="ro_number" placeholder="Recommended"></div>`:''}

        <div class="divider-title">Vehicle</div>
        <div class="field"><label class="field-label">Year *</label><input class="input" name="year" inputmode="numeric" pattern="[0-9]{4}" required placeholder="2024"></div>
        <div class="field"><label class="field-label">Make *</label><input class="input" name="make" required placeholder="Toyota"></div>
        <div class="field full"><label class="field-label">Model *</label><input class="input" name="model" required placeholder="Tacoma"></div>

        <div class="divider-title">Photos</div>
        <div class="photo-grid">
          ${photoSlot('vin','VIN Plate','Driver-side door jamb')}
          ${photoSlot('full','Full View','Show the repair area')}
          ${photoSlot('close','Close-Up','Show the damage clearly')}
        </div>

        <div class="divider-title">Return Quote</div>
        ${advisor?`<div class="field full"><div class="segmented"><button type="button" class="active" data-method="text">Text</button><button type="button" data-method="email">Email</button></div></div>
        <div class="field full"><label class="field-label" id="contactLabel">Advisor Mobile *</label><input class="input" id="returnContact" name="return_contact" type="tel" required placeholder="(512) 555-0123"><div class="helper">The vendor returns price and availability here.</div></div>`:
        `<div class="field full"><label class="field-label">Mobile Number *</label><input class="input" id="returnContact" name="return_contact" type="tel" required placeholder="(512) 555-0123"><div class="helper">The quote returns directly to this number.</div></div>`}
      </div>
      <div class="form-actions"><button class="secondary-button" type="button" id="cancelRequest">Cancel</button><button class="primary-button" type="submit" id="submitRequest">Send request</button></div>
    </form>
  </section>`;
  wirePhotoSlots();
  document.querySelectorAll('[data-method]').forEach(btn=>btn.onclick=()=>setReturnMethod(btn.dataset.method));
  $('#cancelRequest').onclick=home;
  $('#requestForm').onsubmit=submitRequest;
}

function photoSlot(key,title,sub) {
  return `<label class="photo-slot" id="slot-${key}"><input type="file" data-photo="${key}" accept="image/*" capture="environment" required><span class="photo-inner"><span class="photo-label">Add photo</span><b>${title} *</b><small>${sub}</small></span></label>`;
}
function wirePhotoSlots() {
  document.querySelectorAll('[data-photo]').forEach(input=>input.onchange=async()=>{
    if (!input.files?.[0]) return;
    try {
      const dataUrl=await compressImage(input.files[0]);
      state.images[input.dataset.photo]=dataUrl;
      const slot=$(`#slot-${input.dataset.photo}`);
      slot.classList.add('has-image'); slot.style.backgroundImage=`url(${dataUrl})`;
      $('.photo-inner',slot).innerHTML=`<span class="photo-label">Ready</span><b>${input.dataset.photo==='vin'?'VIN Plate':input.dataset.photo==='full'?'Full View':'Close-Up'}</b><small>Tap to replace</small>`;
    } catch { toast('Could not process that photo'); }
  });
}
function compressImage(file, max=1200, quality=.70) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader(); reader.onerror=reject; reader.onload=()=>{
      const img=new Image(); img.onerror=reject; img.onload=()=>{
        let {width,height}=img; const scale=Math.min(1,max/Math.max(width,height)); width=Math.round(width*scale); height=Math.round(height*scale);
        const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height; canvas.getContext('2d').drawImage(img,0,0,width,height);
        resolve(canvas.toDataURL('image/jpeg',quality));
      }; img.src=reader.result;
    }; reader.readAsDataURL(file);
  });
}
function setReturnMethod(method) {
  state.returnMethod=method;
  document.querySelectorAll('[data-method]').forEach(b=>b.classList.toggle('active',b.dataset.method===method));
  const input=$('#returnContact'); const label=$('#contactLabel');
  if (method==='email') { input.type='email'; input.placeholder='mike@dealer.com'; label.textContent='Advisor Email *'; }
  else { input.type='tel'; input.placeholder='(512) 555-0123'; label.textContent='Advisor Mobile *'; }
}
function validateContact(value,method) {
  if(method==='email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  return value.replace(/\D/g,'').length>=10;
}
function submitRequest(e) {
  e.preventDefault(); const form=e.currentTarget;
  if(!form.reportValidity()) return;
  if(!state.images.vin||!state.images.full||!state.images.close) return toast('VIN, full view and close-up are required');
  const fd=new FormData(form); const returnMethod=state.requester==='customer'?'text':state.returnMethod; const contact=String(fd.get('return_contact')||'').trim();
  if(!validateContact(contact,returnMethod)) return toast(`Enter a valid ${returnMethod==='email'?'email':'mobile number'}`);
  const btn=$('#submitRequest'); btn.disabled=true; btn.textContent='Sending…';
  const requestId=`AR-${Date.now().toString().slice(-7)}`;
  const payload={action:'submitRequest',request_id:requestId,dealer:state.config.location.slug,location_id:state.config.location.id,location_name:state.config.location.name,
    issue_key:state.selectedRoute.issue_key,issue_label:state.selectedRoute.issue_label,vendor_id:state.selectedRoute.vendor_id,vendor_slug:state.selectedRoute.vendor_slug,vendor_name:state.selectedRoute.vendor_name,
    requester_type:state.requester,advisor_name:fd.get('advisor_name')||'',customer_name:fd.get('customer_name')||'',ro_number:fd.get('ro_number')||'',year:fd.get('year'),make:fd.get('make'),model:fd.get('model'),return_method:returnMethod,return_contact:contact,
    vin_image:state.images.vin,full_image:state.images.full,close_image:state.images.close};
  const real=mutation(payload);
  if(!real) saveLocalDemo({...payload,status:'open',created_at:new Date().toISOString(),vin_url:state.images.vin,full_url:state.images.full,close_url:state.images.close});
  setTimeout(()=>submissionSuccess(requestId,real,contact),real?1000:250);
}
function saveLocalDemo(record) { const rows=JSON.parse(localStorage.getItem('demoRequests')||'[]'); rows.unshift(record); localStorage.setItem('demoRequests',JSON.stringify(rows.slice(0,40))); }
function submissionSuccess(id,real,contact) {
  resetHistory(); showPublicNav(true); setPublicNav('request');
  app.innerHTML=`<section class="glass-panel"><div class="success-wrap"><div class="success-line"></div><div class="eyebrow">${esc(id)}</div><h2>Request sent</h2>
  <p class="muted">${real?'The request was routed to '+esc(state.selectedRoute.vendor_name)+'.':'Saved locally in demo mode.'}</p>
  <div class="summary-strip"><div><small>Vehicle</small><strong>Request captured</strong></div><div><small>Vendor</small><strong>${esc(state.selectedRoute.vendor_name)}</strong></div><div class="field full"><small>Quote Returns To</small><strong>${esc(contact)}</strong></div></div>
  <div class="form-actions"><button class="primary-button" id="newRequest">New request</button></div></div></section>`;
  $('#newRequest').onclick=home;
}

function quotesView() {
  showPublicNav(true); setPublicNav('quotes'); resetHistory();
  const rows=JSON.parse(localStorage.getItem('demoRequests')||'[]').slice(0,15);
  app.innerHTML=`<section class="screen-header"><div class="eyebrow">This Device</div><h1>Recent requests</h1><p class="subtitle">A quick history for testing. Live vendor status lives in the vendor inbox.</p></section>
  <section class="quote-table">${rows.length?rows.map(r=>simpleQuoteRow(r)).join(''):'<div class="empty-state">No requests on this device yet.</div>'}</section>`;
}
function simpleQuoteRow(r) { return `<div class="quote-row"><span class="vehicle-cell"><strong>${esc(r.year)} ${esc(r.make)} ${esc(r.model)}</strong><small>${esc(r.issue_label)} · ${compactDate(r.created_at)}</small></span><span>${esc(r.customer_name)}</span><span><span class="status-dot ${esc(r.status||'open')}">${esc(r.status||'open')}</span></span></div>`; }

function vendorEntry() {
  showPublicNav(false); resetHistory();
  const params=new URLSearchParams(location.search); state.vendor.slug=params.get('vendor')||state.vendor.slug||state.config.routes[0]?.vendor_slug||'rapid-interior';
  if(!state.vendor.pin) return vendorLogin();
  loadVendorInbox();
}
function vendorLogin(message='') {
  app.innerHTML=`<section class="login-card"><div class="glass-panel"><div class="eyebrow">Vendor Access</div><div class="stage-title"><div><h2>Quote inbox</h2><p class="subtitle">Open requests routed to your company.</p></div></div>
  ${message?`<div class="status-banner">${esc(message)}</div>`:''}
  <div class="field"><label class="field-label">Vendor</label><select class="select" id="vendorSelect">${state.config.routes.map(r=>`<option value="${esc(r.vendor_slug)}" ${r.vendor_slug===state.vendor.slug?'selected':''}>${esc(r.vendor_name)}</option>`).join('')}</select></div>
  <div class="field" style="margin-top:10px"><label class="field-label">PIN</label><input class="input" id="vendorPin" inputmode="numeric" autocomplete="one-time-code" placeholder="2468"></div>
  <div class="form-actions"><button class="secondary-button" id="backPublic">Public view</button><button class="primary-button" id="openInbox">Open inbox</button></div></div></section>`;
  $('#backPublic').onclick=home;
  $('#openInbox').onclick=()=>{state.vendor.slug=$('#vendorSelect').value;state.vendor.pin=$('#vendorPin').value.trim();if(!state.vendor.pin)return toast('Enter the vendor PIN');sessionStorage.setItem('vendorPin',state.vendor.pin);loadVendorInbox();};
}
async function loadVendorInbox(status=state.vendor.status) {
  showPublicNav(false); state.vendor.status=status; app.innerHTML=`<section class="glass-panel"><div class="empty-state">Loading quote inbox…</div></section>`;
  try {
    let data;
    if(endpointReady()) { data=await jsonp({action:'list',vendor:state.vendor.slug,pin:state.vendor.pin,status}); if(!data.ok)throw new Error(data.error||'Vendor access denied'); state.vendor.name=data.vendor_name; state.vendor.requests=data.requests||[]; }
    else { const route=state.config.routes.find(r=>r.vendor_slug===state.vendor.slug);state.vendor.name=route?.vendor_name||'Vendor';state.vendor.requests=JSON.parse(localStorage.getItem('demoRequests')||'[]').filter(r=>r.vendor_slug===state.vendor.slug&&(r.status||'open')===status); }
    renderVendorInbox();
  } catch(err) { state.vendor.pin='';sessionStorage.removeItem('vendorPin');vendorLogin(err.message); }
}
function renderVendorInbox() {
  const rows=state.vendor.requests;
  app.innerHTML=`<section class="vendor-shell">${endpointReady()?'':'<div class="status-banner demo">Demo inbox — connect Apps Script for shared requests.</div>'}
  <div class="vendor-hero"><div><div class="vendor-brand">${esc(state.vendor.name||'Vendor')}</div><h1>Quote inbox</h1></div><button class="secondary-button" id="vendorLogout">Lock</button></div>
  <div class="inbox-tabs">${['open','quoted','resolved'].map(s=>`<button data-status="${s}" class="${state.vendor.status===s?'active':''}">${s[0].toUpperCase()+s.slice(1)}</button>`).join('')}</div>
  <div class="quote-table"><div class="quote-row header"><span>Vehicle</span><span>Issue</span><span>Status</span></div>${rows.length?rows.map((r,i)=>quoteRow(r,i)).join(''):`<div class="empty-state">No ${esc(state.vendor.status)} requests.</div>`}</div></section>`;
  document.querySelectorAll('[data-status]').forEach(b=>b.onclick=()=>loadVendorInbox(b.dataset.status));
  document.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>openQuoteDetail(rows[Number(b.dataset.row)]));
  $('#vendorLogout').onclick=()=>{state.vendor.pin='';sessionStorage.removeItem('vendorPin');vendorLogin();};
}
function quoteRow(r,i) { return `<div class="quote-row" data-row="${i}"><span class="vehicle-cell"><strong>${esc(r.year)} ${esc(r.make)} ${esc(r.model)}</strong><small>${esc(r.location_name||state.config.location.name)} · ${esc(r.advisor_name||r.customer_name)} · ${compactDate(r.created_at)}</small></span><span>${esc(r.issue_label)}</span><span><span class="status-dot ${esc(r.status||'open')}">${esc(r.status||'open')}</span></span></div>`; }
async function openQuoteDetail(summary) {
  showPublicNav(false); pushHistory(()=>loadVendorInbox(state.vendor.status));
  app.innerHTML=`<section class="glass-panel"><div class="empty-state">Opening request…</div></section>`;
  let r=summary;
  if(endpointReady()) {
    try { const data=await jsonp({action:'get',vendor:state.vendor.slug,pin:state.vendor.pin,request_id:summary.request_id}); if(!data.ok)throw new Error(data.error||'Unable to open request'); r=data.request; }
    catch(err){ toast(err.message); return loadVendorInbox(state.vendor.status); }
  }
  renderQuoteDetail(r);
}
function renderQuoteDetail(r) {
  const textContact=String(r.return_contact||'').replace(/[^\d+]/g,'');
  const contactHref=r.return_method==='email'?`mailto:${r.return_contact}`:`sms:${textContact}`;
  app.innerHTML=`<section class="glass-panel"><div class="stage-title"><div><div class="eyebrow">${esc(r.request_id||'Request')}</div><h2>${esc(r.year)} ${esc(r.make)} ${esc(r.model)}</h2><p class="subtitle">${esc(r.location_name)} · ${esc(r.issue_label)}</p></div><span class="route-pill">${esc(r.status||'open')}</span></div>
  <div class="detail-grid"><div class="data-card"><small>Customer</small><strong>${esc(r.customer_name)}</strong></div><div class="data-card"><small>Advisor</small><strong>${esc(r.advisor_name||'Customer direct')}</strong></div><div class="data-card"><small>RO #</small><strong>${esc(r.ro_number||'—')}</strong></div><div class="data-card"><small>Quote Contact</small><strong><a class="contact-link" href="${esc(contactHref)}">${esc(r.return_contact)}</a></strong></div>
  <div class="data-card full"><small>Photos</small><div class="photo-view-grid">${['vin_url','full_url','close_url'].map((k,idx)=>r[k]?`<a href="${esc(r[k])}" target="_blank" rel="noopener"><img class="photo-view" src="${esc(r[k])}" alt="${['VIN plate','Full damage view','Damage close-up'][idx]}"></a>`:`<div class="photo-view" style="display:grid;place-items:center;color:#9aa4b3">${['VIN','FULL','CLOSE'][idx]}</div>`).join('')}</div></div></div>
  ${r.status==='open'?quoteEditor():quotedView(r)}<div class="form-actions"><button class="secondary-button" id="backInbox">Back</button>${r.status!=='resolved'?`<button class="secondary-button" id="resolveRequest">Mark resolved</button>`:''}</div></section>`;
  $('#backInbox').onclick=()=>loadVendorInbox(); if($('#quoteForm'))$('#quoteForm').onsubmit=e=>submitQuote(e,r); if($('#resolveRequest'))$('#resolveRequest').onclick=()=>resolveRequest(r);
}
function quoteEditor() { return `<form id="quoteForm" class="quote-box"><div class="eyebrow">Return Quote</div><div class="form-grid"><div class="field"><label class="field-label">Price *</label><input class="input" name="price" inputmode="decimal" required placeholder="225.00"></div><div class="field"><label class="field-label">Availability *</label><input class="input" name="availability" required placeholder="Today after 2 PM"></div><div class="field full"><label class="field-label">Note</label><input class="input" name="note" placeholder="Optional"></div></div><div class="form-actions"><button class="primary-button" type="submit">Send quote</button></div></form>`; }
function quotedView(r) { return `<div class="quote-box"><div class="eyebrow">Quote</div><div class="summary-strip"><div><small>Price</small><strong>${money(r.quote_price)}</strong></div><div><small>Availability</small><strong>${esc(r.quote_availability||'—')}</strong></div><div class="field full"><small>Sent</small><strong>${compactDate(r.quoted_at)||'—'}</strong></div></div>${r.quote_note?`<p class="muted">${esc(r.quote_note)}</p>`:''}</div>`; }
function quoteMessage(r,price,availability,note) { const who=r.advisor_name?`${r.customer_name}'s `:''; return `${state.vendor.name}: ${who}${r.year} ${r.make} ${r.model} ${r.issue_label} quote — ${money(price)}. Availability: ${availability}.${note?` ${note}`:''}`; }
function submitQuote(e,r) {
  e.preventDefault();const fd=new FormData(e.currentTarget);if(!e.currentTarget.reportValidity())return;const price=fd.get('price'),availability=fd.get('availability'),note=fd.get('note')||'';
  const real=mutation({action:'quote',request_id:r.request_id,vendor:state.vendor.slug,pin:state.vendor.pin,price,availability,note});
  if(!real){const rows=JSON.parse(localStorage.getItem('demoRequests')||'[]');const row=rows.find(x=>x.request_id===r.request_id);if(row){row.status='quoted';row.quote_price=price;row.quote_availability=availability;row.quote_note=note;row.quoted_at=new Date().toISOString();}localStorage.setItem('demoRequests',JSON.stringify(rows));}
  if(r.return_method==='text'){const body=encodeURIComponent(quoteMessage(r,price,availability,note));const phone=String(r.return_contact||'').replace(/[^\d+]/g,'');toast('Quote saved — opening Messages');setTimeout(()=>{window.location.href=`sms:${phone}?&body=${body}`;},300);}else toast(real?'Quote saved — email is being sent':'Demo quote saved');
  setTimeout(()=>loadVendorInbox('quoted'),800);
}
function resolveRequest(r) { const real=mutation({action:'resolve',request_id:r.request_id,vendor:state.vendor.slug,pin:state.vendor.pin}); if(!real){const rows=JSON.parse(localStorage.getItem('demoRequests')||'[]');const row=rows.find(x=>x.request_id===r.request_id);if(row){row.status='resolved';row.resolved_at=new Date().toISOString();}localStorage.setItem('demoRequests',JSON.stringify(rows));} toast('Moved to resolved'); setTimeout(()=>loadVendorInbox('resolved'),450); }

function showSettings(){ $('#endpointInput').value=state.endpoint;$('#sheetBackdrop').classList.remove('hidden');$('#settingsSheet').classList.remove('hidden'); }
function hideSettings(){ $('#sheetBackdrop').classList.add('hidden');$('#settingsSheet').classList.add('hidden'); }
$('#settingsButton').onclick=showSettings;$('#sheetBackdrop').onclick=hideSettings;
$('#saveEndpoint').onclick=async()=>{const value=$('#endpointInput').value.trim();localStorage.setItem('appsScriptEndpoint',value);state.endpoint=value;hideSettings();await loadConfig();home();toast(endpointReady()?'Backend connected':'Check the Apps Script URL');};
$('#clearEndpoint').onclick=()=>{localStorage.removeItem('appsScriptEndpoint');state.endpoint='';state.config=DEMO_CONFIG;hideSettings();setupVisible();home();toast('Demo mode enabled');};
$('#backButton').onclick=()=>{const prev=state.history.pop();updateBack();if(prev)prev();};
$('#brandHome').onclick=home;$('#navRequest').onclick=home;$('#navQuotes').onclick=quotesView;

(async function init(){
  if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
  await loadConfig();
  if(location.hash==='#vendor'||new URLSearchParams(location.search).has('vendor'))vendorEntry();else home();
})();
