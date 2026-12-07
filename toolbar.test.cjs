const fs = require('node:fs');
const assert = require('node:assert/strict');
// Catch menu entries that cannot be placed by the installed drawing engine.
const source = fs.readFileSync(__dirname + '/toolbar.js', 'utf8');
const declarations = fs.readFileSync(__dirname + '/node_modules/lightweight-charts-drawing/dist/index.d.ts', 'utf8');
const supported = new Set([...declarations.match(/type DrawingKind = ([^;]+)/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]));
const menuKinds = new Set([...source.matchAll(/\['([a-z][a-z-]+)','[^']+'/g)].map(m => m[1]));
for (const kind of menuKinds) assert(supported.has(kind), `Menu tool is unsupported: ${kind}`);
assert(menuKinds.size > 70, 'Drawing menu groups are incomplete');
console.log(`Toolbar integration passed: ${menuKinds.size} supported drawing kinds`);
