// ---------- Icons & categories ----------
const ICON = {
  plus:  '<svg viewBox="0 0 24 24"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.4C.9 8.2 3 5 6.3 5c2.2 0 3.9 1.3 5.7 3.3C13.8 6.3 15.5 5 17.7 5 21 5 23.1 8.2 21.6 11.6 19.5 16.4 12 21 12 21z"/></svg>',
  flask: '<svg viewBox="0 0 24 24"><path d="M9 3h6v2h-1v4.5l5.3 9A2 2 0 0 1 17.6 21H6.4a2 2 0 0 1-1.7-2.5L10 9.5V5H9z"/></svg>',
  pill:  '<svg viewBox="0 0 24 24"><g transform="rotate(-45 12 12)"><rect x="2" y="7.5" width="20" height="9" rx="4.5"/><line x1="12" y1="7.5" x2="12" y2="16.5" stroke="var(--c)" stroke-width="1.8"/></g></svg>'
};
const CAT = {
  Hospital:   { color: '#ff4d6d', icon: 'plus'  },
  Clinic:     { color: '#f59e0b', icon: 'heart' },
  Laboratory: { color: '#8b5cf6', icon: 'flask' },
  Pharmacy:   { color: '#14b8a6', icon: 'pill'  }
};
const catOf = c => CAT[c] || CAT.Hospital;
const svgOf = c => ICON[catOf(c).icon];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isMobile = () => window.innerWidth <= 820;

// ---------- Toast ----------
const toastEl = document.getElementById('toast');
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

// SOS: phone pe seedha 1122 dial, laptop pe sirf message (Edge wala box na aaye)
document.getElementById('sos').addEventListener('click', e => {
  if (!window.matchMedia('(pointer: coarse)').matches) {
    e.preventDefault();
    toast('On a phone this button dials Rescue 1122');
  }
});

// ---------- Map ----------
const map = L.map('map', { zoomControl: false }).setView([33.72, 73.12], 11);
map.attributionControl.setPrefix(false);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);

const T = (url, o = {}) => L.tileLayer(url, Object.assign({ maxZoom: 19 }, o));
const bases = {
  'Light': T('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    { maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }),
  'Streets': T('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    { attribution: '&copy; OpenStreetMap contributors' }),
  'Dark': T('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    { maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }),
  'Satellite': T('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles &copy; Esri' }),
  'Topo': T('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Tiles &copy; Esri' }),
  'Terrain': T('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    { subdomains: 'abc', maxNativeZoom: 17, attribution: '&copy; OpenStreetMap, SRTM | OpenTopoMap' })
};

let currentBase = null;
function setBase(name) {
  if (currentBase) map.removeLayer(currentBase);
  currentBase = bases[name];
  currentBase.addTo(map);
  document.querySelectorAll('#switcher button')
    .forEach(b => b.classList.toggle('on', b.dataset.name === name));
}
const sw = document.getElementById('switcher');
Object.keys(bases).forEach(n => {
  const b = document.createElement('button');
  b.textContent = n; b.dataset.name = n;
  b.onclick = () => setBase(n);
  sw.appendChild(b);
});
setBase('Light');

const layer = L.layerGroup().addTo(map);
const rings = L.layerGroup().addTo(map);

// ---------- State ----------
let features = [];
let activeCat = 'All';
let query = '';
let emergencyOnly = false;
let introDone = false;
let userPos = null;
let youMarker = null, youLine = null;
const markers = new Map();

const panel = document.getElementById('panel');
const listEl = document.getElementById('list');

// ---------- Intro ----------
const splash = document.getElementById('splash');
function endIntro() {
  if (introDone) return;
  introDone = true;
  splash.classList.add('hide');
  setTimeout(() => { splash.remove(); fit(visible()); }, 700);
}
document.getElementById('enterBtn').addEventListener('click', endIntro);
setTimeout(endIntro, 8000);

// ---------- Helpers ----------
function fit(data) {
  if (!introDone || !data.length) return;
  const b = L.latLngBounds(data.map(f => [f.geometry.coordinates[1], f.geometry.coordinates[0]]));
  const pad = isMobile()
    ? { paddingTopLeft: [30, 90], paddingBottomRight: [30, Math.round(innerHeight * 0.4)] }
    : { paddingTopLeft: [440, 80], paddingBottomRight: [50, 50] };
  map.flyToBounds(b, Object.assign({ maxZoom: 16, duration: 1.4 }, pad));
}

// point ko panel ke peeche chhupne se bachao
function focus(latlng, zoom) {
  const p = map.project(latlng, zoom);
  const off = isMobile() ? L.point(0, innerHeight * 0.2) : L.point(-210, 0);
  map.flyTo(map.unproject(p.add(off), zoom), zoom, { duration: 1 });
}

// popup khulte waqt map itna khisakta hai ke popup panel / buttons ke peeche na aaye
function popupOptions() {
  return {
    className: 'glass-popup',
    maxWidth: 320,
    minWidth: 250,
    autoPanPaddingTopLeft: isMobile() ? [16, 120] : [440, 130],
    autoPanPaddingBottomRight: isMobile() ? [16, Math.round(innerHeight * 0.34)] : [30, 40]
  };
}

function makeIcon(cat, i, is24) {
  const c = catOf(cat);
  return L.divIcon({
    className: 'pinwrap',
    html: `<div class="pin" style="--c:${c.color};--d:${i * 50}ms">` +
          (is24 ? '<b class="ripple"></b><b class="ripple r2"></b>' : '') +
          `<span>${svgOf(cat)}</span></div>`,
    iconSize: [40, 40], iconAnchor: [20, 20], popupAnchor: [0, -22]
  });
}

function popupHTML(p, lat, lon) {
  const c = catOf(p.category);
  const pct = Math.max(0, Math.min(100, (p.rating || 0) / 5 * 100));
  let dist = '';
  if (userPos) {
    const km = (map.distance(userPos, [lat, lon]) / 1000).toFixed(1);
    dist = `<div class="pc-row"><span>From you</span><b>${km} km</b></div>`;
  }
  return `<div class="pc" style="--c:${c.color}">
    <div class="pc-top">
      <div class="pc-ico">${svgOf(p.category)}</div>
      <div><small>${esc(p.category)}</small><h3>${esc(p.name)}</h3></div>
    </div>
    <div class="pc-body">
      <p class="pc-addr">${esc(p.address)}</p>
      <div class="pc-badges">
        <span class="badge ${p.open_24h ? 'on' : ''}">${p.open_24h ? 'Open 24 hours' : 'Limited hours'}</span>
        <span class="badge">${esc(p.area)}</span>
      </div>
      <div class="pc-rate"><div class="bar"><i style="width:${pct}%"></i></div><b>${p.rating ? p.rating + ' / 5' : '-'}</b></div>
      <div class="pc-row"><span>Timings</span><b>${esc(p.timings)}</b></div>
      ${dist}
      <div class="pc-actions">
        <a class="main" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}">Get directions</a>
      </div>
      <div class="pc-actions sec">
        <button type="button" class="ghost" data-share>Share</button>
        <button type="button" class="ghost" data-zoom>Zoom in</button>
      </div>
    </div>
  </div>`;
}

function visible() {
  const q = query.trim().toLowerCase();
  return features.filter(f => {
    const p = f.properties;
    if (emergencyOnly && !p.open_24h) return false;
    if (activeCat !== 'All' && p.category !== activeCat) return false;
    if (!q) return true;
    return p.name.toLowerCase().includes(q) ||
           (p.address || '').toLowerCase().includes(q) ||
           (p.area || '').toLowerCase().includes(q) ||
           p.category.toLowerCase().includes(q);
  });
}

function distKm(f) {
  const [lon, lat] = f.geometry.coordinates;
  return map.distance(userPos, [lat, lon]) / 1000;
}

function setActiveItem(id) {
  document.querySelectorAll('.item').forEach(li => {
    const on = li.dataset.id === String(id);
    li.classList.toggle('active', on);
    if (on && !isMobile()) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

function countUp(el, to) {
  let n = 0;
  const step = Math.max(1, Math.ceil(to / 18));
  const t = setInterval(() => {
    n = Math.min(to, n + step);
    el.textContent = n;
    if (n >= to) clearInterval(t);
  }, 45);
}

// ---------- Render ----------
function render() {
  let data = visible();
  if (userPos) data = data.slice().sort((a, b) => distKm(a) - distKm(b));
  layer.clearLayers();
  rings.clearLayers();
  markers.clear();
  listEl.innerHTML = '';

  if (!data.length) listEl.innerHTML = '<li class="empty">No facilities match your filters.</li>';

  data.forEach((f, i) => {
    const [lon, lat] = f.geometry.coordinates;
    const p = f.properties;
    const c = catOf(p.category);

    const m = L.marker([lat, lon], { icon: makeIcon(p.category, i, p.open_24h), fid: p.id })
      .bindPopup(() => popupHTML(p, lat, lon), popupOptions())
      .addTo(layer);
    m.featureProps = p;
    markers.set(p.id, m);

    if (emergencyOnly && p.open_24h) {
      L.circle([lat, lon], { radius: 600, color: c.color, weight: 1.5, dashArray: '5 6',
        fillColor: c.color, fillOpacity: 0.12, interactive: false }).addTo(rings);
    }

    const kmTag = userPos ? `<span class="km">${distKm(f).toFixed(1)} km</span>` : '';
    const li = document.createElement('li');
    li.className = 'item';
    li.dataset.id = p.id;
    li.style.setProperty('--c', c.color);
    li.style.animationDelay = (i * 35) + 'ms';
    li.innerHTML = `<span class="av" style="--c:${c.color}">${svgOf(p.category)}</span>
      <div><h4>${esc(p.name)}</h4>
      <p>${esc(p.category)} &middot; ${esc(p.area)}${p.open_24h ? ' &middot; <span class="t24">24h</span>' : ''}</p></div>
      <div class="side">${p.rating ? `<span class="r">&#9733; ${p.rating}</span>` : ''}${kmTag}</div>`;
    li.onclick = () => {
      if (isMobile()) panel.classList.add('collapsed');
      focus(L.latLng(lat, lon), 17);
      setTimeout(() => m.openPopup(), 1050);
    };
    listEl.appendChild(li);
  });

  listEl.scrollTop = 0;
  fit(data);
}

function buildChips() {
  const wrap = document.getElementById('chips');
  const counts = {};
  features.forEach(f => counts[f.properties.category] = (counts[f.properties.category] || 0) + 1);
  const cats = ['All', ...Object.keys(CAT).filter(k => counts[k])];
  wrap.innerHTML = '';
  cats.forEach(c => {
    const b = document.createElement('button');
    b.className = 'chip' + (c === activeCat ? ' active' : '');
    b.style.setProperty('--c', c === 'All' ? '#0e1530' : CAT[c].color);
    b.innerHTML = `<i></i>${c}${c === 'All' ? '' : ' ' + counts[c]}`;
    b.onclick = () => { activeCat = c; buildChips(); render(); };
    wrap.appendChild(b);
  });
}

function fillStats() {
  countUp(document.getElementById('statTotal'), features.length);
  countUp(document.getElementById('stat24'), features.filter(f => f.properties.open_24h).length);
  countUp(document.getElementById('statHosp'), features.filter(f => f.properties.category === 'Hospital').length);
}

// ---------- Popup events ----------
map.on('popupopen', e => {
  const node = e.popup.getElement();
  const src = e.popup._source;

  const zoomBtn = node && node.querySelector('[data-zoom]');
  if (zoomBtn) zoomBtn.onclick = () => map.flyTo(e.popup.getLatLng(), 18, { duration: 0.9 });

  const shareBtn = node && node.querySelector('[data-share]');
  if (shareBtn && src && src.featureProps) {
    shareBtn.onclick = async () => {
      const p = src.featureProps;
      const ll = src.getLatLng();
      const url = `https://www.google.com/maps/search/?api=1&query=${ll.lat},${ll.lng}`;
      const text = `${p.name} - ${p.address}`;
      try {
        if (navigator.share) {
          await navigator.share({ title: p.name, text, url });
        } else {
          await navigator.clipboard.writeText(`${text}\n${url}`);
          toast('Link copied');
        }
      } catch (err) { /* user ne cancel kiya */ }
    };
  }
  if (src && src.options.fid) setActiveItem(src.options.fid);
});
map.on('popupclose', () => setActiveItem(-1));

document.getElementById('search').addEventListener('input', e => { query = e.target.value; render(); });
document.getElementById('emergency').addEventListener('change', e => { emergencyOnly = e.target.checked; render(); });
document.getElementById('handle').onclick = () => panel.classList.toggle('collapsed');

// ---------- Nearest facility (PostGIS via /api/nearby) ----------
document.getElementById('locateBtn').onclick = () => {
  const note = document.getElementById('nearNote');
  if (!navigator.geolocation) { note.textContent = 'Location is not supported on this device.'; return; }
  note.textContent = 'Locating you...';
  navigator.geolocation.getCurrentPosition(async pos => {
    const { latitude: lat, longitude: lon } = pos.coords;
    userPos = L.latLng(lat, lon);
    if (youMarker) map.removeLayer(youMarker);
    if (youLine) map.removeLayer(youLine);
    youMarker = L.marker(userPos, {
      icon: L.divIcon({ className: 'pinwrap', html: '<div class="you"></div>', iconSize: [18, 18], iconAnchor: [9, 9] })
    }).addTo(map);
    try {
      const res = await fetch(`/api/nearby?lat=${lat}&lon=${lon}${emergencyOnly ? '&only24=1' : ''}`);
      const rows = await res.json();
      if (!res.ok) throw new Error(rows.detail || rows.error);
      const n = rows[0];
      note.textContent = `Nearest${emergencyOnly ? ' 24h' : ''}: ${n.name} (${(n.distance_m / 1000).toFixed(1)} km)`;

      render(); // list nearest-first sort ho jayegi, km ke saath

      const m = markers.get(n.id);
      if (m) {
        youLine = L.polyline([userPos, m.getLatLng()],
          { color: '#4f46e5', weight: 3, dashArray: '6 9' }).addTo(map);
        if (isMobile()) panel.classList.add('collapsed');
        const pad = isMobile()
          ? { paddingTopLeft: [40, 100], paddingBottomRight: [40, Math.round(innerHeight * 0.35)] }
          : { paddingTopLeft: [450, 90], paddingBottomRight: [70, 70] };
        map.flyToBounds(L.latLngBounds([userPos, m.getLatLng()]),
          Object.assign({ maxZoom: 16, duration: 1.3 }, pad));
        setTimeout(() => m.openPopup(), 1400);
      }
    } catch (err) {
      note.textContent = 'Could not fetch nearby facilities.';
    }
  }, () => { note.textContent = 'Location permission denied.'; });
};

// ---------- Load data ----------
fetch('/api/hospitals')
  .then(async r => {
    const body = await r.json();
    if (!r.ok) throw new Error(body.detail || body.error || ('API error ' + r.status));
    return body;
  })
  .then(fc => {
    features = fc.features || [];
    fillStats();
    buildChips();
    render();
  })
  .catch(err => {
    listEl.innerHTML =
      `<li class="item" style="opacity:1"><div><h4>Data load nahi hua</h4><p>${esc(err.message)}</p></div></li>`;
  });