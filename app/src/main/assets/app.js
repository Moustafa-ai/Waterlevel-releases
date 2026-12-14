const $ = id => document.getElementById(id);
const native = window.Android;
const info = native ? JSON.parse(native.info())
  : { ydpi: 420, density: 2.75, hasTorch: true, maxStrength: 5, gravity: true, accelerometer: true, gyroscope: true, magnetometer: true };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const buzz = ms => native && native.vibrate(ms);
let page = 'level';

/* ---------- التنقل ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  page = b.dataset.p;
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.page').forEach(x => x.classList.toggle('on', x.id === page));
  document.body.classList.remove('ok');
  wasLevel = false;
  if (page === 'ruler') drawRuler();
  if (page === 'calib') drawCard();
});

/* ---------- الميزان ---------- */
for (const id of ['ticks', 'ticks2']) {
  let s = '';
  for (let a = 0; a < 360; a += 6) s += `<line class="tick" y1="-144" y2="${a % 30 ? -138 : -132}" transform="rotate(${a})"/>`;
  $(id).innerHTML = s;
}
const DEG = 180 / Math.PI;
let cal = store.get('cal', {});
let reading = null, held = false, wasLevel = false, samples = [];

// الوضع (مسطح ولا واقف على حرف) وزوايا الجهاز من متجه الجاذبية
function angles(x, y, z) {
  const n = Math.hypot(x, y, z) || 1;
  if (Math.abs(z) / n > 0.707) {
    return { key: 'flat', a: Math.asin(x / n) * DEG, b: Math.asin(y / n) * DEG };
  }
  const roll = Math.atan2(x, y) * DEG;
  const q = Math.round(roll / 90);
  return { key: 'edge' + ((q + 4) % 4), a: roll - q * 90, b: 0, roll };
}

window.onGravity = (x, y, z) => {
  const r = angles(x, y, z);
  if (samples.length >= 40) samples.shift();
  samples.push(r);
  if (held || page !== 'level') return;
  const off = cal[r.key] || [0, 0];
  reading = { ...r, a: r.a - off[0], b: r.b - off[1], off: off[0] };
  render(reading);
};

const fmt = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1) + '°';

function render(r) {
  const flat = r.key === 'flat';
  const total = flat ? Math.hypot(r.a, r.b) : Math.abs(r.a);
  const level = total < 0.5;
  $('flat').toggleAttribute('hidden', !flat);
  $('edge').toggleAttribute('hidden', flat);
  $('mode').textContent = flat ? 'سطح أفقي' : 'على الحرف';
  $('deg').textContent = fmt(total);
  $('status').textContent = level ? 'مستوي تمامًا' : 'مش مستوي';
  $('lx').textContent = flat ? 'يمين / شمال' : 'ميل الحرف';
  $('ly').textContent = flat ? 'قدّام / ورا' : 'الزاوية المتممة';
  $('vx').textContent = fmt(r.a);
  $('vy').textContent = fmt(flat ? r.b : 90 - Math.abs(r.a));
  $('slope').textContent = (Math.tan(Math.min(total, 80) / DEG) * 100).toFixed(1) + '%';
  if (flat) {
    // الفقاعة بتروح ناحية الطرف العالي، ومداها 15 درجة
    const k = 130 / 15, d = total * k, f = d > 128 ? 128 / d : 1;
    $('bubble').setAttribute('cx', r.a * k * f);
    $('bubble').setAttribute('cy', -r.b * k * f);
  } else {
    $('horizon').setAttribute('transform', `rotate(${r.roll - r.off})`);
  }
  // الأنبوبتين: الفقاعة بتروح للطرف العالي. على الحرف بتشتغل الأنبوبة اللي في وضع أفقي بس
  const q = flat ? 0 : +r.key.slice(4);
  setVial('vialH', flat ? r.a : [r.a, null, -r.a, null][q]);
  setVial('vialV', flat ? r.b : [null, -r.a, null, r.a][q]);
  document.body.classList.toggle('ok', level);
  if (level && !wasLevel) buzz(35);
  // هامش صغير عشان الاهتزاز ما يتكررش على الحد
  wasLevel = level || (wasLevel && total < 0.8);
}

// deg موجبة = يمين أو فوق ، null = الأنبوبة مش مستخدمة في الوضع ده
function setVial(id, deg) {
  const v = $(id), off = deg === null;
  const p = off ? 0 : Math.max(-1, Math.min(1, deg / 15));
  v.classList.toggle('off', off);
  v.classList.toggle('level', !off && Math.abs(deg) < 0.5);
  v.style.setProperty('--p', id === 'vialV' ? -p : p);
}

$('hold').onclick = () => {
  held = !held;
  $('hold').textContent = held ? 'إلغاء التثبيت' : 'تثبيت القراءة';
  $('hold').classList.toggle('active', held);
  buzz(20);
};

/* ---------- معايرة الميزان: قراءتين بينهم لفة 180° ---------- */
let first = null, busy = false;
const average = () => {
  const last = samples.slice(-30), key = last.length && last[0].key;
  if (last.length < 10 || last.some(s => s.key !== key)) return null;
  const mean = f => last.reduce((t, s) => t + s[f], 0) / last.length;
  const a = mean('a'), b = mean('b');
  if (last.some(s => Math.abs(s.a - a) > 0.6 || Math.abs(s.b - b) > 0.6)) return null;
  return { key, a, b };
};
function calStep(n, text, button) {
  document.querySelectorAll('.steps i').forEach((e, i) => e.classList.toggle('done', i < n));
  $('calText').textContent = text;
  $('calBtn').textContent = button;
}
$('calBtn').onclick = () => {
  if (busy) return;
  busy = true;
  $('calBtn').textContent = 'ثبّت الموبايل...';
  samples = [];
  setTimeout(() => {
    busy = false;
    const now = average();
    if (!now) return calStep(first ? 1 : 0, 'الموبايل كان بيتحرك. ثبّته وجرّب تاني.', 'إعادة');
    if (!first) {
      first = now;
      return calStep(1, 'لِفّ الموبايل 180 درجة في نفس المكان (لو واقف على حرفه اعكس وشّه)، واضغط كمّل.', 'كمّل');
    }
    if (now.key !== first.key) return calStep(1, 'خلّي الموبايل بنفس الوضع زي أول قراءة وجرّب تاني.', 'كمّل');
    const off = [(first.a + now.a) / 2, (first.b + now.b) / 2];
    first = null;
    if (Math.max(Math.abs(off[0]), Math.abs(off[1])) > 8)
      return calStep(0, 'الفرق كبير أوي، غالبًا اللفة ما كانتش مظبوطة. ابدأ من الأول.', 'ابدأ');
    cal[now.key] = off;
    store.set('cal', cal);
    buzz(80);
    calStep(2, 'تمت المعايرة واتحفظت.', 'معايرة من جديد');
  }, 1500);
};
$('calReset').onclick = () => {
  cal = {}; first = null; store.set('cal', cal);
  calStep(0, 'اتمسحت المعايرة، ورجعنا لقراءة المستشعر الأصلية.', 'ابدأ');
};

/* ---------- المسطرة ---------- */
let factor = store.get('factor', 1), unit = 'cm', pos = 0;
const ZERO = 24; // مكان الصفر من فوق
const pxPerMm = () => info.ydpi / info.density / 25.4 * factor;

function drawRuler() {
  const h = $('ruler').clientHeight, mm = pxPerMm();
  const step = unit === 'cm' ? mm : mm * 25.4 / 16;
  const major = unit === 'cm' ? 10 : 16, half = major / 2;
  let s = '';
  for (let i = 0; ZERO + i * step < h; i++) {
    const y = ZERO + i * step;
    const len = i % major === 0 ? 46 : i % half === 0 ? 32 : unit === 'in' && i % 4 === 0 ? 24 : unit === 'in' && i % 2 === 0 ? 18 : 14;
    s += `<line x1="0" x2="${len}" y1="${y}" y2="${y}" stroke="var(--${i % major ? 'muted' : 'text'})" stroke-width="1"/>`;
    if (i % major === 0) s += `<text x="58" y="${y + 6}" fill="var(--text)" font-size="17">${i / major}</text>`;
  }
  $('scale').innerHTML = `<svg width="100" height="${h}">${s}</svg>`;
  setMarker(pos || ZERO + 50 * mm);
}
function setMarker(y) {
  pos = Math.max(ZERO, Math.min($('ruler').clientHeight - 24, y));
  $('marker').style.top = pos - 1 + 'px';
  const cm = (pos - ZERO) / pxPerMm() / 10, inch = cm / 2.54;
  $('len').textContent = (unit === 'cm' ? cm : inch).toFixed(2);
  $('len2').textContent = unit === 'cm' ? `cm  =  ${inch.toFixed(2)} in` : `in  =  ${cm.toFixed(2)} cm`;
}
$('ruler').addEventListener('pointerdown', drag);
$('ruler').addEventListener('pointermove', e => e.buttons && drag(e));
function drag(e) {
  if (e.target.closest('.seg')) return;
  setMarker(e.clientY - $('ruler').getBoundingClientRect().top);
}
document.querySelectorAll('#unit button').forEach(b => b.onclick = () => {
  unit = b.dataset.u;
  document.querySelectorAll('#unit button').forEach(x => x.classList.toggle('on', x === b));
  drawRuler();
});

function drawCard() { $('cardShape').style.width = 53.98 * pxPerMm() + 'px'; }
function setFactor(f) { factor = +f; store.set('factor', factor); $('scaleRange').value = factor; drawCard(); }
$('scaleRange').value = factor;
$('scaleRange').oninput = e => setFactor(e.target.value);
$('scaleReset').onclick = () => setFactor(1);

$('sensorList').innerHTML = [
  ['مستشعر الجاذبية (للميزان)', info.gravity], ['مقياس التسارع', info.accelerometer],
  ['الجيروسكوب', info.gyroscope], ['البوصلة المغناطيسية', info.magnetometer], ['فلاش الكشاف', info.hasTorch]
].map(([n, ok]) => `<li><span>${n}</span><b class="${ok ? '' : 'no'}">${ok ? 'موجود' : 'غير موجود'}</b></li>`).join('');

/* ---------- الكشاف ---------- */
let on = false, tmode = 'steady', timer = null;
const strength = $('strength');
strength.max = strength.value = info.maxStrength;
$('powerBox').hidden = info.maxStrength <= 1;

const light = v => !native || native.torch(v, +strength.value);
function stopTorch() {
  clearTimeout(timer);
  light(false);
}
function run() {
  clearTimeout(timer);
  if (tmode === 'steady') return light(true);
  // [مدة, شغال؟] ، وحدة SOS = 200ms
  let seq;
  if (tmode === 'strobe') {
    const half = 500 / $('speed').value;
    seq = [[half, true], [half, false]];
  } else {
    seq = [];
    [1, 1, 1, 3, 3, 3, 1, 1, 1].forEach((u, i) => seq.push([u * 200, true], [(i === 2 || i === 5 ? 3 : i === 8 ? 7 : 1) * 200, false]));
  }
  let i = 0;
  (function tick() {
    const [ms, v] = seq[i++ % seq.length];
    light(v);
    timer = setTimeout(tick, ms);
  })();
}
function setPower(v) {
  if (v && (!info.hasTorch || !light(true))) { $('torchState').textContent = 'الكشاف مش متاح دلوقتي'; buzz(120); return; }
  on = v;
  $('power').classList.toggle('on', on);
  $('quickTorch').classList.toggle('on', on);
  $('torchState').textContent = on ? 'شغال' : 'مطفي';
  on ? run() : stopTorch();
}
$('power').onclick = $('quickTorch').onclick = () => { buzz(25); setPower(!on); };
document.querySelectorAll('#tmode button').forEach(b => b.onclick = () => {
  tmode = b.dataset.m;
  document.querySelectorAll('#tmode button').forEach(x => x.classList.toggle('on', x === b));
  $('speedBox').hidden = tmode !== 'strobe';
  if (on) run();
});
$('speed').oninput = () => on && run();
strength.oninput = () => on && tmode === 'steady' && light(true);
// الوميض وSOS بيقفوا لما تخرج من البرنامج، والإضاءة الثابتة بتفضل
window.onAppPause = () => { if (on && tmode !== 'steady') setPower(false); };

/* ---------- الإعدادات: المظهر ---------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  store.set('theme', t);
  document.querySelectorAll('#theme button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  native && native.theme(t === 'dark');
}
document.querySelectorAll('#theme button').forEach(b => b.onclick = () => setTheme(b.dataset.t));
setTheme(store.get('theme', 'dark'));

/* ---------- الإعدادات: التحديثات ---------- */
let upState = 'idle';
$('ver').textContent = (info.version || '1.03') + 'v';
const settingsTab = document.querySelector('nav [data-p=settings]');

window.onUpdate = (state, version, notes) => {
  upState = state;
  const texts = {
    checking: ['بنشوف...', 'استنى'],
    latest: ['إنت على أحدث نسخة.', 'البحث عن تحديث'],
    available: [`فيه نسخة جديدة ${version}v`, 'تنزيل وتثبيت'],
    permission: ['اسمح للبرنامج بتثبيت التحديثات، وارجع ودوس تاني.', 'تنزيل وتثبيت'],
    downloading: ['بينزّل التحديث...', 'استنى'],
    ready: ['التحديث نزل. وافق على التثبيت.', 'تنزيل تاني'],
    failed: ['التنزيل فشل. اتأكد من النت وجرّب تاني.', 'تنزيل وتثبيت'],
    error: ['معرفناش نوصل للتحديثات. اتأكد من النت وجرّب تاني.', 'البحث عن تحديث']
  };
  $('upText').textContent = texts[state][0];
  $('upBtn').textContent = texts[state][1];
  $('upBtn').disabled = state === 'checking' || state === 'downloading';
  if (state === 'available' || state === 'latest') {
    $('upNotes').textContent = notes;
    $('upNotes').hidden = state !== 'available' || !notes;
    settingsTab.classList.toggle('dot-new', state === 'available');
  }
};
function check() { onUpdate('checking', '', ''); native ? native.checkUpdate() : onUpdate('latest', '', ''); }
$('upBtn').onclick = () => {
  if (['available', 'permission', 'ready', 'failed'].includes(upState)) native && native.installUpdate();
  else check();
};
if (native) check(); // فحص هادي مع فتح البرنامج
