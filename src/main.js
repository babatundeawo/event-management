import './style.css';
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile, sendEmailVerification, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { getFirestore, collection, query, orderBy, onSnapshot, doc, runTransaction, addDoc, deleteDoc, getDocs, serverTimestamp, where } from 'firebase/firestore';
import QRCode from 'qrcode';

const env = import.meta.env;
const app = initializeApp({ apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID });
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = ['Technology', 'Music', 'Business', 'Education', 'Faith', 'Sports', 'Social'];
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
let user = null, events = [], loaded = false, tab = 'upcoming';

function toast(m) {
  const t = $('#toast'); t.textContent = m; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 3500);
}
const errText = (e) => ({ 'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account. Try logging in.', 'auth/weak-password': 'Use a password of at least 6 characters.', 'auth/invalid-email': 'That email address does not look right.', 'permission-denied': 'You do not have permission to do that.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.', 'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.', 'auth/unauthorized-domain': 'This website address is not yet allowed in Firebase (Authentication > Settings > Authorized domains).' }[e.code] || e.message || 'Something went wrong.');

function nav() {
  $('#nav').innerHTML = `<div class="bar"><a class="brand" href="#/">Gather</a><nav class="bar" style="padding:0" aria-label="Main"><a href="#/">Events</a>${user ? `<a href="#/tickets">My tickets</a><a href="#/manage">My events</a><a href="#/create">Create event</a><button class="link" id="out">Log out</button>` : `<a href="#/login">Log in</a>`}</nav></div>`;
  const o = $('#out'); if (o) o.onclick = () => signOut(auth).then(() => { location.hash = '#/'; });
}

const seatsLeft = (e) => Math.max(0, e.capacity - (e.registered || 0));

function card(e) {
  const past = e.date < today(), full = seatsLeft(e) === 0;
  return `<article class="card"><span class="tag">${esc(e.category)}</span><h3>${esc(e.title)}</h3><p class="meta">${fmt(e.date)} at ${esc(e.time)}</p><p class="meta">${esc(e.venue)}, ${esc(e.city)}</p><p>${esc(e.description).slice(0, 140)}</p><p class="meta"><span class="tag ${e.price ? '' : 'free'}">${e.price ? 'Paid: ' + esc(e.price) : 'Free'}</span> &nbsp; Seats left: <strong>${seatsLeft(e)}</strong></p><div class="row">${past ? '<span class="meta">This event has ended</span>' : full ? '<button class="btn" disabled>Full</button>' : `<button class="btn" data-reg="${e.id}">${user ? 'Register' : 'Log in to register'}</button>`}<a class="btn ghost" href="#/event/${e.id}">Details and share</a></div></article>`;
}

function home() {
  $('#app').innerHTML = `<section class="hero"><h1>Find your next event.</h1><p>Browse, register in one tap and carry your ticket as a QR code.</p></section><div class="tools"><div><label for="q" class="sr">Search</label><input id="q" type="search" placeholder="Search events or city" autocomplete="off"></div><div><label for="cat" class="sr">Category</label><select id="cat"><option value="">All categories</option>${CATS.map((c) => `<option>${c}</option>`).join('')}</select></div><div><label for="pr" class="sr">Price</label><select id="pr"><option value="">Free and paid</option><option value="free">Free</option><option value="paid">Paid</option></select></div></div><div class="tabs"><button class="btn ${tab === 'upcoming' ? '' : 'ghost'}" data-tab="upcoming">Upcoming</button><button class="btn ${tab === 'past' ? '' : 'ghost'}" data-tab="past">Past</button></div><div id="list" class="grid" aria-live="polite"></div>`;
  ['#q', '#cat', '#pr'].forEach((s) => $(s).addEventListener('input', list));
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; home(); }));
  list();
}

function list() {
  const el = $('#list'); if (!el) return;
  if (!loaded) { el.innerHTML = '<div class="skeleton"></div>'.repeat(3); return; }
  const q = $('#q').value.toLowerCase(), c = $('#cat').value, p = $('#pr').value, t = today();
  const rows = events.filter((e) => (tab === 'upcoming' ? e.date >= t : e.date < t) && (!c || e.category === c) && (!p || (p === 'free') === !e.price) && (!q || (e.title + ' ' + e.city + ' ' + e.venue).toLowerCase().includes(q)));
  if (tab === 'past') rows.reverse();
  el.innerHTML = rows.length ? rows.map(card).join('') : '<p class="empty">No events match yet.</p>';
}

async function register(id) {
  if (!user) { location.hash = '#/login'; return; }
  const eref = doc(db, 'events', id), aref = doc(db, 'events', id, 'attendees', user.uid), tref = doc(db, 'users', user.uid, 'tickets', id);
  try {
    await runTransaction(db, async (t) => {
      const [e, a] = await Promise.all([t.get(eref), t.get(aref)]);
      if (a.exists()) throw new Error('You are already registered for this event.');
      const d = e.data();
      if ((d.registered || 0) >= d.capacity) throw new Error('Sorry, this event is full.');
      const ticket = 'TKT-' + crypto.randomUUID().slice(0, 8).toUpperCase();
      t.update(eref, { registered: (d.registered || 0) + 1 });
      t.set(aref, { name: user.displayName || '', email: user.email, ticket, createdAt: serverTimestamp() });
      t.set(tref, { eventId: id, title: d.title, date: d.date, time: d.time, venue: d.venue, city: d.city, ticket });
    });
    toast('You are registered!'); location.hash = '#/tickets';
  } catch (e) { toast(errText(e)); }
}

async function cancel(id) {
  if (!confirm('Cancel your registration?')) return;
  const eref = doc(db, 'events', id), aref = doc(db, 'events', id, 'attendees', user.uid), tref = doc(db, 'users', user.uid, 'tickets', id);
  try {
    await runTransaction(db, async (t) => {
      const e = await t.get(eref), a = await t.get(aref);
      if (e.exists() && a.exists()) t.update(eref, { registered: Math.max(0, (e.data().registered || 1) - 1) });
      if (a.exists()) t.delete(aref);
      t.delete(tref);
    });
    toast('Registration cancelled.'); tickets();
  } catch (e) { toast(errText(e)); }
}

function eventView(id) {
  if (!loaded) { $('#app').innerHTML = '<div class="skeleton"></div>'; return; }
  const e = events.find((x) => x.id === id);
  if (!e) { $('#app').innerHTML = '<div class="panel"><h1>Event not found</h1><p>It may have been deleted.</p><a class="btn" href="#/">See all events</a></div>'; return; }
  const link = location.origin + location.pathname + '#/event/' + e.id;
  const p2 = (n) => String(n).padStart(2, '0');
  const ed = new Date(e.date + 'T' + e.time); ed.setHours(ed.getHours() + 2);
  const start = e.date.replace(/-/g, '') + 'T' + e.time.replace(':', '') + '00';
  const end = `${ed.getFullYear()}${p2(ed.getMonth() + 1)}${p2(ed.getDate())}T${p2(ed.getHours())}${p2(ed.getMinutes())}00`;
  const gcal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) + '&dates=' + start + '/' + end + '&details=' + encodeURIComponent(e.description + '\n\n' + link) + '&location=' + encodeURIComponent(e.venue + ', ' + e.city);
  const wa = 'https://wa.me/?text=' + encodeURIComponent(`${e.title} - ${fmt(e.date)} at ${e.time}, ${e.venue}, ${e.city}\n${link}`);
  const past = e.date < today(), full = seatsLeft(e) === 0;
  $('#app').innerHTML = `<div class="panel" style="max-width:720px"><a href="#/">&larr; All events</a><p><span class="tag">${esc(e.category)}</span></p><h1>${esc(e.title)}</h1><p class="meta">${fmt(e.date)} at ${esc(e.time)}</p><p class="meta">${esc(e.venue)}, ${esc(e.city)}</p><p style="white-space:pre-wrap">${esc(e.description)}</p><p class="meta"><span class="tag ${e.price ? '' : 'free'}">${e.price ? 'Paid: ' + esc(e.price) : 'Free'}</span> &nbsp; Seats left: <strong>${seatsLeft(e)}</strong></p><div class="row">${past ? '<span class="meta">This event has ended</span>' : full ? '<button class="btn" disabled>Full</button>' : `<button class="btn" data-reg="${e.id}">${user ? 'Register' : 'Log in to register'}</button>`}<a class="btn ghost" href="${gcal}" target="_blank" rel="noopener">Add to Google Calendar</a></div><h2>Share this event</h2><div class="row"><a class="btn ghost" href="${wa}" target="_blank" rel="noopener">Share on WhatsApp</a><button class="btn ghost" data-copy="${esc(link)}">Copy link</button></div></div>`;
}

function needLogin() {
  if (user) return false;
  $('#app').innerHTML = '<div class="panel"><h1>Please log in</h1><p><a class="btn" href="#/login">Log in or register</a></p></div>';
  return true;
}

function login() {
  let mode = 'in';
  const draw = () => {
    $('#app').innerHTML = `<div class="panel"><h1>${mode === 'in' ? 'Log in' : 'Create account'}</h1><form id="f">${mode === 'up' ? '<label for="n">Full name</label><input id="n" required autocomplete="name">' : ''}<label for="em">Email</label><input id="em" type="email" required autocomplete="email" inputmode="email"><label for="pw">Password</label><input id="pw" type="password" minlength="6" required autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}"><p><button class="btn" id="go">${mode === 'in' ? 'Log in' : 'Sign up'}</button></p></form><p class="meta">or</p><p><button class="btn ghost" id="g" type="button">Continue with Google</button></p><button class="link" id="sw">${mode === 'in' ? 'New here? Create an account' : 'Have an account? Log in'}</button></div>`;
    $('#g').onclick = async () => {
      try { await signInWithPopup(auth, new GoogleAuthProvider()); location.hash = '#/'; } catch (e) { toast(errText(e)); }
    };
    $('#sw').onclick = () => { mode = mode === 'in' ? 'up' : 'in'; draw(); };
    $('#f').onsubmit = async (ev) => {
      ev.preventDefault(); const b = $('#go'); b.disabled = true;
      try {
        if (mode === 'in') await signInWithEmailAndPassword(auth, $('#em').value, $('#pw').value);
        else {
          const c = await createUserWithEmailAndPassword(auth, $('#em').value, $('#pw').value);
          await updateProfile(c.user, { displayName: $('#n').value.trim() });
          sendEmailVerification(c.user).catch(() => {});
        }
        location.hash = '#/';
      } catch (e) { toast(errText(e)); b.disabled = false; }
    };
  };
  draw();
}

function create() {
  if (needLogin()) return;
  $('#app').innerHTML = `<div class="panel"><h1>Create event</h1><form id="f"><label for="t">Event name</label><input id="t" required maxlength="120"><label for="d">Description</label><textarea id="d" rows="4" required maxlength="2000"></textarea><label for="c">Category</label><select id="c">${CATS.map((c) => `<option>${c}</option>`).join('')}</select><label for="dt">Date</label><input id="dt" type="date" min="${today()}" required><label for="tm">Time</label><input id="tm" type="time" required><label for="v">Venue</label><input id="v" required maxlength="120"><label for="ci">City</label><input id="ci" required maxlength="80"><label for="cp">Maximum capacity</label><input id="cp" type="number" min="1" max="100000" required inputmode="numeric"><label for="pr">Price (leave empty if free)</label><input id="pr" type="number" min="0" step="any" inputmode="decimal"><p><button class="btn" id="go">Publish event</button></p></form></div>`;
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault(); const b = $('#go'); b.disabled = true;
    try {
      await addDoc(collection(db, 'events'), { title: $('#t').value.trim(), description: $('#d').value.trim(), category: $('#c').value, date: $('#dt').value, time: $('#tm').value, venue: $('#v').value.trim(), city: $('#ci').value.trim(), capacity: parseInt($('#cp').value, 10), price: Number($('#pr').value) || 0, registered: 0, ownerUid: user.uid, createdAt: serverTimestamp() });
      toast('Event published.'); location.hash = '#/manage';
    } catch (e) { toast(errText(e)); b.disabled = false; }
  };
}

async function tickets() {
  if (needLogin()) return;
  $('#app').innerHTML = '<h1>My tickets</h1><div id="tk" class="grid"><div class="skeleton"></div></div>';
  const snap = await getDocs(collection(db, 'users', user.uid, 'tickets'));
  const rows = snap.docs.map((d) => d.data()).sort((a, b) => a.date.localeCompare(b.date));
  const html = await Promise.all(rows.map(async (t) => {
    const qr = await QRCode.toDataURL(`${t.ticket}|${t.eventId}|${user.uid}`, { margin: 1, width: 320 });
    const body = encodeURIComponent(`Your ticket for ${t.title}\nDate: ${fmt(t.date)} ${t.time}\nVenue: ${t.venue}, ${t.city}\nTicket number: ${t.ticket}`);
    return `<article class="card"><h3>${esc(t.title)}</h3><p class="meta">${fmt(t.date)} at ${esc(t.time)}</p><p class="meta">${esc(t.venue)}, ${esc(t.city)}</p><p><strong>${esc(t.ticket)}</strong></p><img class="qr" src="${qr}" alt="QR code for ticket ${esc(t.ticket)}"><div class="row"><a class="btn ghost" href="mailto:${encodeURIComponent(user.email)}?subject=${encodeURIComponent('Ticket: ' + t.title)}&body=${body}">Email my ticket</a><button class="btn danger" data-cancel="${esc(t.eventId)}">Cancel</button></div></article>`;
  }));
  $('#tk').innerHTML = html.join('') || '<p class="empty">No tickets yet. <a href="#/">Browse events</a>.</p>';
}

async function manage() {
  if (needLogin()) return;
  $('#app').innerHTML = '<h1>My events</h1><div id="mg" class="grid"><div class="skeleton"></div></div><div id="att"></div>';
  const snap = await getDocs(query(collection(db, 'events'), where('ownerUid', '==', user.uid)));
  const mine = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.date.localeCompare(a.date));
  $('#mg').innerHTML = mine.map((e) => `<article class="card"><h3>${esc(e.title)}</h3><p class="meta">${fmt(e.date)} - ${e.registered || 0} of ${e.capacity} registered</p><div class="row"><button class="btn ghost" data-att="${e.id}">Attendees</button><button class="btn danger" data-del="${e.id}">Delete</button></div></article>`).join('') || '<p class="empty">You have not created any events. <a href="#/create">Create one</a>.</p>';
}

async function attendees(id) {
  const snap = await getDocs(collection(db, 'events', id, 'attendees'));
  const rows = snap.docs.map((d) => d.data());
  const csvCell = (v) => '"' + String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
  const csv = 'Name,Email,Ticket\n' + rows.map((r) => [r.name, r.email, r.ticket].map(csvCell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  $('#att').innerHTML = `<h2>Attendees (${rows.length})</h2><p><a class="btn ghost" download="attendees.csv" href="${url}">Export CSV</a></p><div class="scroll"><table><tr><th>Name</th><th>Email</th><th>Ticket</th></tr>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.ticket)}</td></tr>`).join('')}</table></div>`;
}

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.copy) {
    navigator.clipboard.writeText(b.dataset.copy).then(() => toast('Link copied.'), () => toast('Could not copy. Copy the address from the browser bar instead.'));
  } else if (b.dataset.reg) register(b.dataset.reg);
  else if (b.dataset.cancel) cancel(b.dataset.cancel);
  else if (b.dataset.att) attendees(b.dataset.att).catch((e) => toast(errText(e)));
  else if (b.dataset.del && confirm('Delete this event for everyone?')) {
    try { await deleteDoc(doc(db, 'events', b.dataset.del)); toast('Event deleted.'); manage(); } catch (e) { toast(errText(e)); }
  }
});

function route() {
  nav();
  const r = location.hash.replace('#/', '').split('/')[0];
  ({ login, create, tickets, manage, event: () => eventView(location.hash.split('/')[2]) }[r] || home)();
  $('#app').focus({ preventScroll: true });
}

onSnapshot(query(collection(db, 'events'), orderBy('date')), (s) => { events = s.docs.map((d) => ({ id: d.id, ...d.data() })); loaded = true; list(); if (location.hash.startsWith('#/event/')) eventView(location.hash.split('/')[2]); }, (e) => { loaded = true; toast(errText(e)); list(); });
onAuthStateChanged(auth, (u) => { user = u; route(); });
addEventListener('hashchange', route);
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}));
