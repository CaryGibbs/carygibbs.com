// ============================================================
// LOBE LIMPET — password strength check (shared)
// ------------------------------------------------------------
// One place that decides whether a password is strong enough.
// Used at sign-up, at sign-in (to catch weak passwords on
// existing accounts and force a change), on the "choose your
// password" screen, and wherever an adult sets a password for
// someone (password-help.js).
//
//   const r = checkPasswordStrength(pw, { name, email });
//   if (!r.ok) showError(r.message);
//
// Returns { ok: true } or { ok: false, reason, message }.
// reason is one of: 'short' | 'common' | 'personal'.
//
// We can only ever check a password we have in the clear (the
// moment it's typed). Firebase stores a salted hash, so there's
// no way to scan existing accounts in bulk — weak existing
// passwords are caught the next time that person signs in.
// ============================================================

export const MIN_LENGTH = 8;

// The passwords people actually pick most. Lower-case; compared
// case-insensitively. Short list on purpose — the pattern checks
// below catch the long tail (sequences, repeats, keyboard runs).
const COMMON = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', 'p@ssword', 'p@ssw0rd',
  'passport', 'welcome', 'welcome1', 'welcome123', 'letmein', 'letmein1', 'iloveyou',
  'admin', 'admin123', 'administrator', 'root', 'guest', 'user', 'login', 'test', 'test123',
  'changeme', 'default', 'secret', 'master', 'access', 'superman', 'batman', 'football',
  'baseball', 'dragon', 'monkey', 'monkey123', 'sunshine', 'princess', 'princess1',
  'shadow', 'michael', 'jennifer', 'thomas', 'charlie', 'charlie1', 'jordan', 'hannah',
  'liverpool', 'arsenal', 'chelsea', 'ferrari', 'cheese', 'cookie', 'chocolate', 'pokemon',
  'starwars', 'computer', 'internet', 'samsung', 'google', 'whatever', 'nothing', 'trustno1',
  'freedom', 'hello', 'hello123', 'blink182', 'zxcvbnm', 'qazwsx', 'qazwsxedc', 'qweasdzxc',
  'qwerty', 'qwerty1', 'qwerty123', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'abc123', 'abcd1234',
  '1q2w3e4r', '1q2w3e4r5t', '1qaz2wsx', 'q1w2e3r4', 'aaaaaa', 'aaaaaaaa', '000000', '0000000',
  '00000000', '111111', '1111111', '11111111', '121212', '123123', '123321', '112233',
  '654321', '666666', '696969', '777777', '888888', '999999', '123qwe', 'qwe123',
  'lobelimpet', 'limpet', 'revision', 'school', 'student', 'teacher', 'parent',
]).add('1234').add('12345').add('123456').add('1234567').add('12345678')
  .add('123456789').add('1234567890').add('12345678910');

const DIGITS = '01234567890';
const KEYBOARD = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];

// A run like 12345678, 87654321, abcdefgh — mostly consecutive
// characters. Flags strings that are essentially one straight line.
function isSequence(s) {
  if (s.length < 4) return false;
  let up = 0, down = 0;
  for (let i = 1; i < s.length; i++) {
    const d = s.charCodeAt(i) - s.charCodeAt(i - 1);
    if (d === 1) up++;
    else if (d === -1) down++;
  }
  const steps = s.length - 1;
  return up >= steps - 1 || down >= steps - 1;
}

// aaaaaaaa, or a short block repeated (ababab, abcabcabc)
function isRepeat(s) {
  if (/^(.)\1+$/.test(s)) return true;
  for (let unit = 1; unit <= s.length / 2; unit++) {
    if (s.length % unit) continue;
    if (s.slice(0, unit).repeat(s.length / unit) === s) return true;
  }
  return false;
}

// A straight run across one keyboard row (qwertyui, asdfghjk)
function isKeyboardRun(s) {
  return KEYBOARD.some(row => {
    const r = row, rr = [...row].reverse().join('');
    return r.includes(s) || rr.includes(s);
  });
}

function stripToCore(s) {
  // compare ignoring a single trailing "!" or run of digits people
  // tack on to get past rules — "password1", "qwerty123!"
  return s.toLowerCase().replace(/[!.]+$/, '').replace(/\d+$/, '');
}

// pw: the password. name/email: optional, to catch people using their own.
export function checkPasswordStrength(pw, { name = '', email = '' } = {}) {
  const value = String(pw ?? '');
  if (value.length < MIN_LENGTH) {
    return { ok: false, reason: 'short', message: `Use at least ${MIN_LENGTH} characters.` };
  }

  const lower = value.toLowerCase();
  const core = stripToCore(value);

  const commonMsg = 'That password is too easy to guess. Please pick a less common one — a few unrelated words work well.';
  if (COMMON.has(lower) || (core.length >= 3 && COMMON.has(core))) return { ok: false, reason: 'common', message: commonMsg };
  if (isRepeat(value)) return { ok: false, reason: 'common', message: commonMsg };
  if (/^\d+$/.test(value) && isSequence(value)) return { ok: false, reason: 'common', message: commonMsg };
  if (isSequence(lower)) return { ok: false, reason: 'common', message: commonMsg };
  if (lower.length <= 12 && isKeyboardRun(lower)) return { ok: false, reason: 'common', message: commonMsg };

  // Their own name or email used as the password
  const localPart = String(email).split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const nameSquashed = String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
  const pwSquashed = lower.replace(/[^a-z0-9]/g, '');
  if (localPart.length >= 4 && pwSquashed === localPart) return { ok: false, reason: 'personal', message: "Please don't use your email address as your password." };
  if (nameSquashed.length >= 4 && pwSquashed === nameSquashed) return { ok: false, reason: 'personal', message: "Please don't use your name as your password." };

  return { ok: true };
}
