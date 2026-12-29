// Finds user-visible text that is still hardcoded in web/src: JSX text, text attributes / props, and literals handed to
// the functions that show text. Parses with the TypeScript compiler (web/'s own copy), so comments and logs don't count.
//   node tests/i18n/leftovers.mjs      prints "file:line kind text"
// tests/i18n/i18n.spec.ts runs it and compares the result with the short allow-list there.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = path.join(root, 'web/src');
const ts = createRequire(path.join(root, 'web/package.json'))('typescript');

/** Attributes and object keys whose string value ends up on screen (or in a screen reader). */
const TEXT_PROPS = new Set(['title', 'label', 'aria-label', 'placeholder', 'alt', 'hint', 'value', 'note', 'sub', 'subtitle', 'text', 'k', 'v']);
/** Calls that show their string arguments. */
const TEXT_CALLS = new Set(['showToast', 'flash', 'setErr', 'setSubTask', 'setDone', 'openSyncAdvice', 'onSummary']);
const SKIP_DIRS = new Set(['i18n']);

/** Looks like words: two letters in a row, and not a css class, id, codec or key ("rq-close", "epp_x", "a.b"). */
const words = (s) => /\p{L}{2}/u.test(s);
const human = (s) => words(s) && (/^\p{Lu}/u.test(s.trim()) || /\s/.test(s.trim()));

export function leftovers() {
  const out = [];
  const files = readdirSync(src, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && /\.tsx?$/.test(d.name));
  for (const d of files) {
    const file = path.join(d.parentPath ?? d.path, d.name);
    const rel = path.relative(src, file).split(path.sep).join('/');
    if (rel.split('/').some((p) => SKIP_DIRS.has(p)) || rel.endsWith('/i18n.ts')) continue;
    const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (node, kind, text) => out.push({ file: rel, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, kind, text: text.trim().replace(/\s+/g, ' ') });
    /** Every literal an expression can evaluate to (through ?:, ||, ??, + and templates), but not the arguments of calls. */
    const literals = (e, kind) => {
      if (!e) return;
      if (ts.isStringLiteralLike(e)) return void (human(e.text) && add(e, kind, e.text));
      if (ts.isTemplateExpression(e)) {
        const text = e.head.text + e.templateSpans.map((s) => '…' + s.literal.text).join('');
        if (words(text.replace(/https?:\/\/\S*/g, ''))) add(e, kind, text);
        return e.templateSpans.forEach((s) => literals(s.expression, kind));
      }
      if (ts.isConditionalExpression(e)) return literals(e.whenTrue, kind), literals(e.whenFalse, kind);
      if (ts.isBinaryExpression(e)) {
        const op = e.operatorToken.kind;
        if (op === ts.SyntaxKind.PlusToken || op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) literals(e.left, kind);
        if (op === ts.SyntaxKind.PlusToken || op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.AmpersandAmpersandToken) literals(e.right, kind);
        return;
      }
      if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) return literals(e.expression, kind);
    };
    const visit = (n) => {
      if (ts.isJsxText(n) && words(n.text)) add(n, 'text', n.text);
      else if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) literals(n.expression, 'text');
      else if (ts.isJsxAttribute(n) && TEXT_PROPS.has(n.name.getText(sf)) && n.initializer) literals(ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer, n.name.getText(sf));
      else if (ts.isPropertyAssignment(n) && TEXT_PROPS.has(n.name.getText(sf).replace(/['"]/g, ''))) literals(n.initializer, n.name.getText(sf));
      else if (ts.isCallExpression(n) && TEXT_CALLS.has(ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText(sf))) n.arguments.forEach((a) => literals(a, 'call'));
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const x of leftovers()) console.log(`${x.file}:${x.line}  ${x.kind}  ${x.text}`);
