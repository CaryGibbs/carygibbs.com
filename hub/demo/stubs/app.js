// LOBE LIMPET DEMO: stand-ins for firebase-app and firebase-storage.
// Uploads go nowhere: the visitor is told uploads are switched off in the demo.
export const initializeApp = (cfg, name) => ({ name: name || '[DEFAULT]', options: cfg });
export const deleteApp = async () => {};
export const getApp = () => ({ name: '[DEFAULT]' });
export const getApps = () => [];
export const getStorage = () => ({});
export const ref = (s, p) => ({ fullPath: p });
export const uploadBytes = async () => { window.LLDemo?.note('Uploads are switched off in the demo.'); throw new Error('demo'); };
export const uploadBytesResumable = () => ({ on: () => {} });
export const getDownloadURL = async () => '';
export const deleteObject = async () => {};
export const listAll = async () => ({ items: [], prefixes: [] });
