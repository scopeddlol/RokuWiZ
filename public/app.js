const $ = id => document.getElementById(id);
let state = null;
let busy = false;
let online = false;
let editingUntil = 0;
const whiteColor = kelvin => kelvin < 3000 ? '#ffc078' : kelvin < 4500 ? '#ffdfb6' : '#d6e9ff';
function render(data) {
  state = data;
  $('bulb-ip').textContent = data.ip;
  $('power').setAttribute('aria-checked', String(data.state));
  $('power-label').textContent = data.state ? 'On · ready for your next mood' : 'Off · a little quiet';
  $('brightness').value = data.dimming ?? 100;
  $('brightness-value').textContent = `${data.dimming ?? 100}%`;
  $('temperature').value = data.temp ?? 2700;
  $('temperature-value').textContent = data.sceneId ? 'Scene active' : data.temp ? `${data.temp} K` : 'Color mode';
  const rgb = ['r', 'g', 'b'].every(k => Number.isInteger(data[k]));
  const hex = rgb ? '#' + ['r','g','b'].map(k => data[k].toString(16).padStart(2, '0')).join('') : whiteColor(data.temp ?? 2700);
  $('color').value = hex;
  $('color-value').textContent = hex.toUpperCase();
  document.documentElement.style.setProperty('--light', hex);
  $('bulb').classList.toggle('off', !data.state);
  $('halo').style.opacity = data.state ? .1 + (data.dimming ?? 100) / 500 : 0;
  document.querySelectorAll('[data-color]').forEach(el => el.classList.toggle('selected', rgb && el.dataset.color === hex));
}
function availability() {
  $('settings').disabled = busy || !online;
  $('power').disabled = busy || !online;
  $('refresh').disabled = busy;
  $('save-address').disabled = busy;
  $('bulb-address').disabled = busy;
  $('connection').textContent = busy ? 'Updating…' : online ? 'Connected locally' : 'Disconnected';
  $('connection').classList.toggle('online', online);
}
async function request(params, quiet = false) {
  if (busy) return;
  busy = true;
  availability();
  if (!quiet) { $('message').textContent = params ? 'Applying your setting…' : 'Checking your light…'; $('message').classList.remove('error'); }
  try {
    const response = await fetch('/api/light', params ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(9000) } : { signal: AbortSignal.timeout(9000) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not reach the light.');
    online = true;
    render(data);
    $('message').textContent = params ? 'Setting applied · confirmed by your bulb' : 'Live state from your bulb';
    $('message').classList.remove('error');
  } catch (error) {
    online = false;
    // Restore the last confirmed settings if a change failed.
    if (state) render(state);
    $('message').textContent = error.name === 'TimeoutError' ? 'Connection timed out. Try refreshing.' : error.message;
    $('message').classList.add('error');
  } finally { busy = false; availability(); }
}
$('power').onclick = () => request({ state: !state.state });
$('brightness').oninput = event => { editingUntil = Date.now() + 5000; $('brightness-value').textContent = `${event.target.value}%`; };
$('brightness').onchange = event => request({ dimming: Number(event.target.value) });
$('temperature').oninput = event => { editingUntil = Date.now() + 5000; $('temperature-value').textContent = `${event.target.value} K`; };
$('temperature').onchange = event => request({ state: true, temp: Number(event.target.value) });
function setColor(hex) { request({ state: true, r: parseInt(hex.slice(1,3),16), g: parseInt(hex.slice(3,5),16), b: parseInt(hex.slice(5,7),16) }); }
$('color').oninput = () => { editingUntil = Date.now() + 15000; };
$('color').onchange = event => setColor(event.target.value);
document.querySelectorAll('[data-color]').forEach(el => el.onclick = () => setColor(el.dataset.color));
document.querySelectorAll('[data-temp]').forEach(el => el.onclick = () => request({ state: true, temp: Number(el.dataset.temp), dimming: Number(el.dataset.dim) }));
$('refresh').onclick = () => request();
setInterval(() => { if (!document.hidden && !busy && Date.now() > editingUntil) request(null, true); }, 8000);
async function loadSettings() {
  busy = true;
  availability();
  try {
    const response = await fetch('/api/settings');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load settings.');
    $('bulb-address').value = data.ip;
    $('bulb-ip').textContent = data.ip;
  } catch (error) { $('address-status').textContent = error.message; }
  finally { busy = false; availability(); }
  await request();
}
$('connection-form').onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  const ip = $('bulb-address').value.trim();
  busy = true;
  availability();
  $('address-status').textContent = 'Saving address…';
  let saved = false;
  try {
    const response = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ip }), signal: AbortSignal.timeout(9000) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not save address.');
    $('bulb-ip').textContent = data.ip;
    $('bulb-address').value = data.ip;
    state = null;
    online = false;
    $('power-label').textContent = 'Checking the saved address…';
    $('address-status').textContent = 'Address saved. Checking connection…';
    saved = true;
  } catch (error) { $('address-status').textContent = error.message; }
  finally { busy = false; availability(); }
  if (saved) {
    await request();
    $('address-status').textContent = online ? 'Address saved. Connected to your light.' : 'Address saved. Light not reachable yet; check the address and power.';
  }
};
loadSettings();
