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
  // password variants
  'password', 'password1', 'password12', 'password123', 'password1234', 'passwords', 'passw0rd',
  'p@ssword', 'p@ssw0rd', 'pa55word', 'passw0rd1', 'mypassword', 'passport', 'pass', 'pass123',
  'passw', 'motdepasse', 'contraseña', 'contrasena',
  // welcome / login / admin
  'welcome', 'welcome1', 'welcome123', 'welcome12', 'letmein', 'letmein1', 'letmein123',
  'admin', 'admin1', 'admin123', 'admin1234', 'administrator', 'root', 'root123', 'toor',
  'guest', 'guest123', 'user', 'user123', 'login', 'login123', 'test', 'test123', 'test1234',
  'changeme', 'changeme123', 'default', 'secret', 'secret123', 'master', 'master123', 'access',
  'access123', 'temp', 'temp123', 'demo', 'demo123', 'oracle', 'manager', 'service',
  // love / feelings / words
  'iloveyou', 'iloveyou1', 'iloveyou2', 'ilove', 'loveme', 'lovely', 'forever', 'princess',
  'princess1', 'princess123', 'sunshine', 'sunshine1', 'flower', 'flowers', 'butterfly',
  'babygirl', 'babyboy', 'baby', 'angel', 'angel1', 'angels', 'freedom', 'whatever',
  'nothing', 'trustno1', 'trustno', 'hello', 'hello1', 'hello123', 'helloworld', 'hey',
  'hottie', 'bitch', 'fuckyou', 'fuckoff', 'asshole', 'cocacola', 'pepsi',
  // superheroes / films / games / pop
  'superman', 'superman1', 'batman', 'batman1', 'spiderman', 'ironman', 'starwars',
  'pokemon', 'pokemon1', 'minecraft', 'minecraft1', 'fortnite', 'roblox', 'nintendo',
  'playstation', 'xbox', 'gaming', 'gamer', 'naruto', 'dragonball',
  // sport / teams
  'football', 'football1', 'footy', 'baseball', 'basketball', 'soccer', 'hockey', 'rugby',
  'cricket', 'tennis', 'golf', 'liverpool', 'liverpool1', 'arsenal', 'arsenal1', 'chelsea',
  'chelsea1', 'mufc', 'manutd', 'manunited', 'spurs', 'everton', 'rangers', 'celtic',
  'ferrari', 'ferrari1', 'yankees', 'cowboys', 'lakers',
  // animals / food / misc nouns
  'dragon', 'dragon1', 'monkey', 'monkey1', 'monkey123', 'tigger', 'tiger', 'kitten', 'kitty',
  'puppy', 'dolphin', 'penguin', 'cheese', 'cookie', 'cookies', 'chocolate', 'coffee', 'orange',
  'apple', 'banana', 'peanut', 'pepper', 'ginger', 'buster', 'bailey', 'charlie', 'charlie1',
  // tech / brands
  'computer', 'computer1', 'internet', 'samsung', 'samsung1', 'google', 'google1', 'android',
  'iphone', 'windows', 'linux', 'facebook', 'instagram', 'snapchat', 'tiktok', 'youtube',
  'whatsapp', 'twitter', 'netflix', 'amazon', 'yahoo', 'hotmail', 'gmail',
  // names
  'michael', 'michael1', 'jennifer', 'thomas', 'thomas1', 'jordan', 'jordan1', 'jordan23',
  'hannah', 'daniel', 'david', 'james', 'robert', 'john', 'joshua', 'andrew', 'george',
  'harry', 'jack', 'oliver', 'charlotte', 'jessica', 'ashley', 'amanda', 'nicole', 'taylor',
  'anthony', 'joseph', 'william', 'matthew', 'mother', 'father', 'family',
  // keyboard runs / patterns (non-sequential, so listed explicitly)
  'zxcvbnm', 'zxcvbn', 'qazwsx', 'qazwsxedc', 'qweasdzxc', 'qwerty', 'qwerty1', 'qwerty12',
  'qwerty123', 'qwertyui', 'qwertyuiop', 'asdf', 'asdfgh', 'asdfghjk', 'asdfghjkl', 'asdfjkl',
  'abc123', 'abcd1234', 'abcdef', 'abc12345', '1q2w3e', '1q2w3e4r', '1q2w3e4r5t', '1qaz2wsx',
  'q1w2e3r4', 'zaq12wsx', 'qwertyuiop', 'poiuyt', 'mnbvcxz', '147258369', '159753',
  'qwer1234', 'qweqwe', 'asdasd', 'zxczxc',
  // repeated digits / simple numbers
  'aaaaaa', 'aaaaaaaa', 'abcabc', '000000', '0000000', '00000000', '111111', '1111111',
  '11111111', '222222', '333333', '121212', '123123', '123321', '112233', '147147', '159159',
  '654321', '666666', '696969', '777777', '888888', '999999', '101010', '202020', '123qwe',
  'qwe123', '1234abcd', 'a1b2c3', 'a1b2c3d4', 'abcd123', 'abc123456',
  // dates / years people use
  '19700101', '20000000', '12345a', '111222', '696969', 'may2024', 'summer', 'winter',
  'spring', 'autumn', 'january', 'december',
  // app / context specific
  'lobelimpet', 'limpet', 'lobe', 'revision', 'revise', 'school', 'school1', 'student',
  'student1', 'teacher', 'teacher1', 'parent', 'homework', 'maths', 'science', 'english',
]).add('1234').add('12345').add('123456').add('1234567').add('12345678')
  .add('123456789').add('1234567890').add('12345678910').add('123456a')
  .add('11111').add('00000').add('98765').add('55555');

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
