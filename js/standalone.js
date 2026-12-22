window.showToast = message => { const status = document.getElementById('status'); status.textContent = String(message); let toast = document.getElementById('room-toast'); if (!toast) { toast = document.createElement('div'); toast.id='room-toast'; toast.setAttribute('role','status'); toast.style.cssText='position:fixed;bottom:90px;left:12px;right:12px;padding:12px;background:#20343e;color:white;z-index:10001;pointer-events:none'; document.body.appendChild(toast); } toast.textContent=String(message); clearTimeout(window.roomToastTimer); window.roomToastTimer=setTimeout(()=>toast.remove(),4500); };
window.PsychologyRoom.open().then(() => {
  let storage;
  try { storage = window.localStorage; } catch { /* language switching works without storage */ }
  window.PsykoLocale?.init(document, storage);
});
