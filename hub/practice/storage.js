// ============================================================
// LOBE LIMPET practice mode: uploads are off
// Pictures and pages already saved still show (getDownloadURL is real);
// nothing new is uploaded or deleted while practising.
// ============================================================
export * from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

const off = () => {
  window.LL_PRACTICE?.note?.('Practice mode: uploads are switched off here, so nothing is added to their account.');
  return Promise.reject(Object.assign(new Error('Uploads are switched off in practice mode'), { code: 'storage/unauthorized' }));
};
export const uploadBytes = off;
export const uploadString = off;
export const deleteObject = async () => {};
export function uploadBytesResumable() {
  const p = off(); p.catch(() => {});
  return { on: (ev, progress, error) => { setTimeout(() => error?.(Object.assign(new Error('Uploads are switched off in practice mode'), { code: 'storage/unauthorized' })), 0); return () => {}; },
    then: (a, b) => p.then(a, b), catch: f => p.catch(f), cancel: () => true, pause: () => true, resume: () => true };
}
