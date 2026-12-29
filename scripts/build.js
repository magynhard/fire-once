/**
 * Release build script (zero extra dependencies beyond terser).
 *
 * Usage:
 *   node scripts/build.js         # build dist/ without bumping version
 *   node scripts/build.js --bump  # bump patch version and build dist/
 */
const fs = require('fs');
const path = require('path');
const { minify } = require('terser');

const rootDir = path.resolve(__dirname, '..');
const packageJsonPath = path.join(rootDir, 'package.json');
const sourcePath = path.join(rootDir, 'src', 'fire-once', 'fire-once.js');
const distDir = path.join(rootDir, 'dist');
const destFile = path.join(distDir, 'fire-once.js');
const destMinFile = path.join(distDir, 'fire-once.min.js');

const buildExclusionMarkers = [
    /\/\/<!-- MODULE -->\/\/([\s\S]*?)\/\/<!-- \/MODULE -->\/\//g,
    /\/\/<!-- DOC -->\/\/([\s\S]*?)\/\/<!-- \/DOC -->\/\//g,
];

const versionRegex = /"version":\s*"([^"]*)"/;

const releaseHeaderTemplate = `/**
 * fire-once
 *
 * Javascript library that ensures that an irregularly but frequently event triggered function is fired only once at the given period.
 *
 * @version {{version}}
 * @date {{date}}
 * @link https://github.com/magynhard/fire-once
 * @author Matthäus J. N. Beyrle
 * @copyright Matthäus J. N. Beyrle
 */
`;

function readVersion() {
    const packageJson = fs.readFileSync(packageJsonPath, 'utf8');
    const match = versionRegex.exec(packageJson);
    if (!match) {
        throw new Error('Could not find version field in package.json');
    }
    return match[1];
}

function buildHeader(version) {
    return releaseHeaderTemplate
        .replace('{{version}}', version)
        .replace('{{date}}', new Date().toISOString());
}

function bumpPatchVersion() {
    const current = readVersion();
    if (!/^\d+\.\d+\.\d+$/.test(current)) {
        throw new Error(`Cannot auto-bump non-standard version '${current}'. Expected X.Y.Z.`);
    }
    const parts = current.split('.').map((n) => parseInt(n, 10));
    parts[parts.length - 1] += 1;
    const next = parts.join('.');

    const rawPackageJson = fs.readFileSync(packageJsonPath, 'utf8');
    const updatedPackageJson = rawPackageJson.replace(versionRegex, `"version": "${next}"`);
    if (updatedPackageJson === rawPackageJson) {
        throw new Error('Failed to update version in package.json');
    }
    fs.writeFileSync(packageJsonPath, updatedPackageJson, 'utf8');

    const rawSourceJs = fs.readFileSync(sourcePath, 'utf8');
    const versionAssignRegex = /FireOnce\._version\s*=\s*"[^"]+";/;
    if (!versionAssignRegex.test(rawSourceJs)) {
        throw new Error('Failed to find FireOnce._version assignment in src/fire-once/fire-once.js');
    }
    const updatedSourceJs = rawSourceJs.replace(versionAssignRegex, `FireOnce._version = "${next}";`);
    fs.writeFileSync(sourcePath, updatedSourceJs, 'utf8');

    return next;
}

async function main() {
    const shouldBump = process.argv.includes('--bump');
    const version = shouldBump ? bumpPatchVersion() : readVersion();
    const header = buildHeader(version);

    console.log(`Building fire-once v${version}${shouldBump ? ' (bumped)' : ''}...`);

    fs.mkdirSync(distDir, { recursive: true });

    let rawSource = fs.readFileSync(sourcePath, 'utf8');
    for (const marker of buildExclusionMarkers) {
        rawSource = rawSource.replace(marker, '');
    }
    rawSource = rawSource.trim();
    const browserGlobalSnippet = `
if (typeof globalThis !== 'undefined') {
    globalThis.FireOnce = FireOnce;
} else if (typeof window !== 'undefined') {
    window.FireOnce = FireOnce;
}
`;
    rawSource = `${rawSource}\n${browserGlobalSnippet}`;

    fs.writeFileSync(destFile, `${header}${rawSource}`, 'utf8');

    const result = await minify(rawSource, {
        ecma: 2018,
        compress: {
            evaluate: false,
        },
        mangle: true,
        keep_classnames: true,
        format: {
            comments: false,
            preamble: header.trimEnd(),
        },
    });

    if (!result.code) {
        throw new Error('Terser produced empty output');
    }

    fs.writeFileSync(destMinFile, `${result.code}\n`, 'utf8');

    const rawSize = fs.statSync(destFile).size;
    const minSize = fs.statSync(destMinFile).size;
    console.log(`  dist/fire-once.js     ${rawSize} B`);
    console.log(`  dist/fire-once.min.js ${minSize} B`);
    console.log('Done.');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
