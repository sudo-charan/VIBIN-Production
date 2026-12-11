const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
let errors = 0, count = 0;
function visit(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules','.expo','.git'].includes(ent.name)) continue;
    const file = path.join(dir,ent.name);
    if (ent.isDirectory()) visit(file);
    else if (/\.tsx?$/.test(file)) {
      ++count;
      const content = fs.readFileSync(file,'utf8');
      const source = ts.createSourceFile(file,content,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
      for (const issue of source.parseDiagnostics) {
        ++errors;
        const loc = source.getLineAndCharacterOfPosition(issue.start??0);
        console.error(`${file}:${loc.line+1}:${loc.character+1}: ${ts.flattenDiagnosticMessageText(issue.messageText,' ')}`);
      }
    }
  }
}
visit(process.cwd());
console.log(`Parsed ${count} TypeScript sources, ${errors} syntax errors.`);
if (errors) process.exitCode = 1;
