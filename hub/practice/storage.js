// ============================================================
// LOBE LIMPET practice mode: uploads
// Pictures already saved still show (getDownloadURL is real). New ones
// (flashcard pictures, pack pictures, in content/) are uploaded for real
// only when revision made in practice mode is real (the student's parent
// or guardian, or an admin: LL_PRACTICE.realCreate); otherwise nothing is
// uploaded or deleted while practising.
// ============================================================
import * as R from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';
export * from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';
const real = r => window.LL_PRACTICE?.realCreate === true && /^content\//.test(r?.fullPath || '');

const off = () => {
  window.LL_PRACTICE?.note?.('Practice mode: uploads are switched off here, so nothing is added to their account.');
  return Promise.reject(Object.assign(new Error('Uploads are switched off in practice mode'), { code: 'storage/unauthorized' }));
};
export const uploadBytes = (r, ...a) => real(r) ? R.uploadBytes(r, ...a) : off();
export const uploadString = (r, ...a) => real(r) ? R.uploadString(r, ...a) : off();
export const deleteObject = r => real(r) ? R.deleteObject(r) : Promise.resolve();
export function uploadBytesResumable(r, ...a) {
  if (real(r)) return R.uploadBytesResumable(r, ...a);
  const p = off(); p.catch(() => {});
  return { on: (ev, progress, error) => { setTimeout(() => error?.(Object.assign(new Error('Uploads are switched off in practice mode'), { code: 'storage/unauthorized' })), 0); return () => {}; },
    then: (a, b) => p.then(a, b), catch: f => p.catch(f), cancel: () => true, pause: () => true, resume: () => true };
}
