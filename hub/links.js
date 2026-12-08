// ============================================================
// LOBE LIMPET: linked adults (Dec 2026)
// After a family or class link changes (a parent or teacher added or
// removed), the Worker works out again which adults are linked through a
// student. The database rules use those lists so an adult can only read
// the records of other adults they share a student with (co-parents'
// names, family Plus), not any adult whose id they know.
// Never throws and never holds anyone up for long: the Worker also checks
// everyone every morning, so a missed call only means a short delay.
// ============================================================
import { workerAction } from './ai.js?v=20261207z3';

export async function linksChanged(studentUid = '') {
  try {
    await Promise.race([
      workerAction('linksChanged', { studentUid: String(studentUid || '') }),
      new Promise(done => setTimeout(done, 4000)),
    ]);
  } catch (e) { console.warn('Linked adults not updated now (the morning check will):', e.message); }
}
