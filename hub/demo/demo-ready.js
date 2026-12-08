/* LOBE LIMPET DEMO: last touches to the family, using the app's own rules
   (a module that runs before the page's own scripts, via demo-mode.js).
   Sam already has every badge he's earned, so pages don't pop
   "17 new badges unlocked!" on each visit. No waiting here, so it's
   finished before any page reads the data. */
import { checkBadges } from '../gamification.js?v=20261207z3';
import { __demoStore as store } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
const sam = store.get('users/demo-sam');
if (sam) sam.badges = checkBadges(sam).badges;
