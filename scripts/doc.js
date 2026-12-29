/**
 * Documentation generation script.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const jsdoc2mdBin = path.join(rootDir, 'node_modules', 'jsdoc-to-markdown', 'bin', 'cli.js');
const sourceFile = path.join(rootDir, 'src', 'fire-once', 'fire-once.js');
const docFile = path.join(rootDir, 'doc', 'fire-once.jsdoc.md');

function beautifyDoc(content) {
    return content
        .replace(/^[\n\r]\*\*Kind[^\n\r]*[\n\r]/gms, '\n')
        .replace(/⇒/g, '&rarr;');
}

try {
    console.log('Generating JSDoc markdown...');
    fs.mkdirSync(path.dirname(docFile), { recursive: true });
    const output = execFileSync(process.execPath, [jsdoc2mdBin, '--files', sourceFile], {
        encoding: 'utf8',
    });
    fs.writeFileSync(docFile, beautifyDoc(output), 'utf8');
    console.log(`Wrote ${path.relative(rootDir, docFile)}`);
} catch (err) {
    console.error(err.message || err);
    process.exit(1);
}
