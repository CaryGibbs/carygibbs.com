// Fill-in marking: repeated printed words, and accents in French and Spanish. node marking_check.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'll-')), 's.mjs');
fs.copyFileSync(path.join(here, '../../hub/spelling.js'), tmp);
const { checkTyped } = await import(pathToFileURL(tmp));
const rw = tmp.replace('s.mjs', 'r.mjs'); fs.copyFileSync(path.join(here, '../../hub/real-words.js'), rw);
const { isRealWord } = await import(pathToFileURL(rw));
const T = [ // typed, answers, sentence, lang, expected (true, false, 'accent'), mode
  ['los nietos', ['nietos'], "The Spanish word for 'grandchildren' is los _____.", 'es', true],
  ['Los nietos.', ['nietos'], "The Spanish word for 'grandchildren' is los _____.", 'es', true],
  ['las nietos', ['nietos'], "The Spanish word for 'grandchildren' is los _____.", 'es', false],
  ['nietas', ['nietos'], "The Spanish word for 'grandchildren' is los _____.", 'es', false],
  ['los', ['nietos'], "is los _____.", 'es', false],
  ["l'éclairage", ['éclairage'], "The French term for lighting is l'_____.", 'fr', true],
  ['l’eclairage', ['éclairage'], "The French term for lighting is l'_____.", 'fr', 'accent'],
  ['titre de séjour', ['titre'], "The French for 'residence permit' is un _____ de séjour.", 'fr', true],
  ['un titre de séjour', ['titre'], "The French for 'residence permit' is un _____ de séjour.", 'fr', true],
  ['secularizacion', ['secularización'], 'is called la _____ (Spanish term).', 'es', 'accent'],
  ['laicite', ['laïcité'], 'is called la _____.', 'fr', 'accent'],
  ['feve', ['fève'], 'is called la _____.', 'fr', 'accent'], ['féve', ['fève'], 'is called la _____.', 'fr', 'accent'],
  ['fêtes', ['fève'], 'is called la _____.', 'fr', false],
  ['debacle', ['débâcle', 'debacle'], 'is la _____.', 'fr', 'accent'], ['débâcle', ['débâcle', 'debacle'], 'is la _____.', 'fr', true], ['tears', ['lágrimas', 'tears'], '_____ fall', 'es', true],
  ['habria', ['habría'], "In the conditional, 'hay' becomes _____.", 'es', false],
  ['estan', ['están'], 'Complete with the correct form of ser or estar (Spanish): Las tiendas _____ cerradas hoy.', 'es', false],
  ['hablo', ['habló'], 'Ayer él _____ conmigo.', 'es', false], ['espana', ['España'], 'Vive en _____.', 'es', false],
  ['si', ['sí'], 'The word for yes is _____.', 'es', false], ['ou', ['où'], 'The word for where is _____.', 'fr', false],
  ['lave', ['lavé'], "Elle s'est _____ les mains.", 'fr', false],
  ['demi-soeur', ['demi-sœur'], 'is une _____.', 'fr', true],
  ['schon', ['schön'], 'The word for beautiful is _____.', '', false],
  ['the nucleus', ['nucleus'], 'DNA is found in the _____ of the cell.', '', true, 'relaxed'],
  ['nucleus of the cell', ['nucleus'], 'DNA is found in the _____ of the cell.', '', true, 'relaxed'],
  ['ribosome', ['nucleus'], 'DNA is found in the _____ of the cell.', '', false, 'relaxed'],
  ['x = 5', ['5'], 'So x = _____', '', true, 'relaxed'], ['necesary', ['necessary'], 'It is _____ to go.', '', false],
  ['affect', ['effect'], 'The _____ was small.', '', false, 'relaxed', ['affect']],
];
// Edexcel French and Spanish: [typed, answer, sentence, lang, right?]
const E = [
  ['imigracion', 'inmigración', 'El tema es la _____.', 'es', true], ['immigration', 'inmigración', 'El tema es la _____.', 'es', false],
  ['telediaro', 'telediario', 'is called el _____ (in Spanish).', 'es', false], ['el teledario', 'telediario', 'is called el _____ (in Spanish).', 'es', true],
  ['nietas', 'nietos', 'is los _____.', 'es', false], ['nieto', 'nietos', 'is los _____.', 'es', false], ['neitos', 'nietos', 'is los _____.', 'es', true],
  ['hambre', 'hombre', 'The word for man is el _____.', 'es', false], ['poison', 'poisson', 'The word for fish is le _____.', 'fr', false],
  ['environment', 'environnement', "The word is l'_____.", 'fr', false], ['environement', 'environnement', "The word is l'_____.", 'fr', true],
  ['clemance', 'clémence', 'known as la _____ de Jo.', 'fr', true], ['hayas aprobabo', 'hayas aprobado', 'Complete with the perfect subjunctive: que tú _____ el examen.', 'es', false],
  ['contratrar', 'contratar', "The verb meaning 'to hire' is _____.", 'es', true], ['rojo', 'roto', 'La copa está _____.', 'es', false],
];
let bad = 0;
for (const [t, a, s, lang, want] of E) for (const edexcel of [true, false]) {
  const got = checkTyped(t, [a], { mode: 'strict', sentence: s, lang, isRealWord: edexcel ? isRealWord : null }).correct;
  if (got !== (edexcel && want)) { bad++; console.log('✗', edexcel ? 'Edexcel' : 'other board', t, '→', got); }
}
for (const [t, a, s, lang, want, mode = 'strict', others = []] of T) {
  const c = checkTyped(t, a, { mode, others, sentence: s, lang }), got = c.correct ? (c.accent ? 'accent' : true) : false;
  if (got !== want) { bad++; console.log('✗', t, '→', got, 'wanted', want); }
}
console.log(bad ? `${bad} FAILED` : `All ${T.length + 2 * E.length} passed`); process.exit(bad ? 1 : 0);
