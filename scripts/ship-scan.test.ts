import type { ShippedFile } from './ship-scan';

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { NO_CONFIG, parsePrivacyConfig } from '../packages/gates/src/privacy-config';
import { sha256 } from '../packages/gates/src/privacy-rules';

import { packPackage } from './pack';
import { readShippedFiles, repoPathOf, scanTarball, shippedFindings } from './ship-scan';

const PACKAGE = 'packages/example';

// Split as the gate's own tests split them, so the tree gate never reads a real address here.
const PRIVATE_IP = `192.168.${'1'}.20`;
const LAN_IP = `10.0.${'0'}.7`;

function file(entry: string, text: string): ShippedFile {
  return { entry, bytes: new TextEncoder().encode(text) };
}

describe('repoPathOf', () => {
  test('places a packed file under its package folder', () => {
    expect(repoPathOf('src/index.ts', PACKAGE)).toBe('packages/example/src/index.ts');
  });

  test('places LICENSE and NOTICE at the repository root, where the pack copies them from', () => {
    expect(repoPathOf('LICENSE', PACKAGE)).toBe('LICENSE');
    expect(repoPathOf('NOTICE', PACKAGE)).toBe('NOTICE');
  });
});

describe('shippedFindings', () => {
  test('passes files that hold no private data', () => {
    const files = [file('package.json', '{"name":"@open-tomato/example"}\n'), file('src/index.ts', 'export const value = 1;\n')];

    expect(shippedFindings(files, PACKAGE, NO_CONFIG)).toEqual([]);
  });

  test('names a private IP address in a shipped source file', () => {
    const files = [file('src/index.ts', `export const value = 1;\nconst host = "${PRIVATE_IP}";\n`)];

    const findings = shippedFindings(files, PACKAGE, NO_CONFIG);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toStartWith('src/index.ts:2');
    expect(findings[0]).toContain('ip-address');
    expect(findings[0]).not.toContain(PRIVATE_IP);
  });

  test('names a banned term by its label, never by the term', () => {
    const config = parsePrivacyConfig(JSON.stringify({ banned: [{ sha256: sha256('zorblax'), label: 'a private machine name' }] }));
    const files = [file('README.md', '# Example\n\nRuns on zorblax.\n')];

    const findings = shippedFindings(files, PACKAGE, config);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain('banned-term');
    expect(findings[0]).toContain('a private machine name');
    expect(findings[0]).not.toContain('zorblax');
  });

  test('passes a finding the project allows at the file\'s repository path', () => {
    const evidence = PRIVATE_IP;
    const config = parsePrivacyConfig(JSON.stringify({
      allow: [{ path: 'packages/example/src/*.ts', rule: 'ip-address', sha256: sha256(evidence), why: 'A documented sample.' }],
    }));
    const files = [file('src/index.ts', `const host = "${evidence}";\n`)];

    expect(shippedFindings(files, PACKAGE, config)).toEqual([]);
  });

  test('names a raw control byte in a shipped file', () => {
    const files = [file('src/index.ts', 'export const value = 1;\u001b[0m\n')];

    const findings = shippedFindings(files, PACKAGE, NO_CONFIG);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toStartWith('src/index.ts:1');
    expect(findings[0]).toContain('0x1b');
  });

  test('refuses a binary file, which no privacy rule can read', () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, ...new TextEncoder().encode(PRIVATE_IP)]);

    const findings = shippedFindings([{ entry: 'logo.png', bytes }], PACKAGE, NO_CONFIG);

    expect(findings).toEqual(['logo.png  unreadable  a binary file or an archive, which no privacy rule can read']);
  });

  test('refuses an archive by its name, whatever its first bytes hold', () => {
    const findings = shippedFindings([file('src/vendor.tgz', 'plain text\n')], PACKAGE, NO_CONFIG);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain('unreadable');
  });

  test('judges a file name, and withholds a name that holds a finding', () => {
    const config = parsePrivacyConfig(JSON.stringify({ banned: [{ sha256: sha256('zorblax'), label: 'a private machine name' }] }));
    const files = [file('README.md', '# Example\n'), file('notes/zorblax.md', 'nothing private here\n')];

    const findings = shippedFindings(files, PACKAGE, config);

    expect(findings).toEqual(['file 2 of 2 (name withheld) (file name)  banned-term  a private machine name']);
  });
});

describe('readShippedFiles', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ship-scan-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test('reads every file a packed tarball holds, so a file outside git is judged too', () => {
    // Arrange: a package whose `files` folder holds a file git never tracked,
    // as a local publish packs it when the repository's .gitignore hides it.
    const pkg = join(dir, 'pkg');
    mkdirSync(join(pkg, 'src'), { recursive: true });
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'ship-fixture', version: '1.0.0', files: ['src'] }));
    writeFileSync(join(pkg, 'src', 'index.ts'), 'export const value = 1;\n');
    writeFileSync(join(pkg, 'src', 'local-notes.ts'), `const host = "${LAN_IP}";\n`);
    const { path } = packPackage(pkg, join(dir, 'out'));

    // Act
    const files = readShippedFiles(path);

    // Assert
    expect(files.map((shipped) => shipped.entry).sort()).toEqual(['package.json', 'src/index.ts', 'src/local-notes.ts']);
    expect(shippedFindings(files, PACKAGE, NO_CONFIG)).toEqual([expect.stringMatching(/^src\/local-notes\.ts:1 {2}ip-address/)]);
  });
});

describe('scanTarball', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ship-scan-tarball-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function packFixture(): { path: string; pkg: string; listed: number } {
    const pkg = join(dir, 'packages', 'fixture');
    mkdirSync(join(pkg, 'src'), { recursive: true });
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'ship-fixture', version: '1.0.0', files: ['src'] }));
    writeFileSync(join(pkg, 'src', 'index.ts'), `const host = "${LAN_IP}";\n`);
    const { path, packed } = packPackage(pkg, join(dir, 'out'));
    return { path, pkg, listed: packed.entries.length };
  }

  test('judges each file at its repository path, so the project\'s reviewed exceptions apply', () => {
    // Arrange
    const { path, pkg, listed } = packFixture();
    const allow = [{ path: 'packages/fixture/src/*.ts', rule: 'ip-address', sha256: sha256(LAN_IP), why: 'A documented sample.' }];
    writeFileSync(join(dir, '.privacy-gate.json'), JSON.stringify({ allow }));

    // Act and assert
    expect(scanTarball(path, pkg, dir, listed)).toEqual([]);
  });

  test('reports a finding the repository does not allow', () => {
    const { path, pkg, listed } = packFixture();

    expect(scanTarball(path, pkg, dir, listed)).toEqual(['src/index.ts:1  ip-address']);
  });

  test('throws when it reads fewer files than the tarball lists', () => {
    const { path, pkg, listed } = packFixture();

    expect(() => scanTarball(path, pkg, dir, listed + 1)).toThrow(/which lists/);
  });
});
