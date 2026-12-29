/**
 * Ship scan: judges every file inside a packed tarball by the repository's
 * own privacy and control-byte rules, the ones `bun run gates` runs on
 * the tree.
 *
 * The tree gates read what git tracks, while a release publishes a
 * tarball, and the two can differ. The pack copies a package's whole
 * folder, so a local publish ships a file under the package's `files`
 * that the repository's `.gitignore` hides from git, and from the tree
 * gates with it. The first version of every package is published from a
 * clone, where the workflow's gates never run, so the tarball itself is
 * what has to be judged.
 *
 * `scripts/pack.ts` (the pack check) and `scripts/publish-package.ts` run
 * it on each tarball they pack.
 */

import type { Allowance, PrivacyConfig } from '../packages/gates/src/privacy-config';
import type { Finding } from '../packages/gates/src/privacy-rules';

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { isScannable, scanBuffer, scanText } from '../packages/gates/src/control-byte-gate';
import { readPrivacyConfig } from '../packages/gates/src/privacy-config';
import { scan, sha256 } from '../packages/gates/src/privacy-rules';

/** One file inside a tarball: its path without the `package/` prefix, and its bytes. */
export interface ShippedFile {
  readonly entry: string;
  readonly bytes: Uint8Array;
}

/** Files the pack writes from the repository root, never from the package folder. */
const ROOT_COPIES: ReadonlySet<string> = new Set(['LICENSE', 'NOTICE']);

/** A NUL in the first bytes marks a binary file, as the privacy gate decides it. */
const BINARY_PROBE = 8000;

/** Archive names: an archive hides its files from every rule, whatever its first bytes hold. */
const ARCHIVE = /\.(?:tgz|tar|gz|zip|7z|bz2|xz)$/i;

/**
 * Where a packed file sits in the repository, so the path rules (the
 * sample folders and the reviewed exceptions) judge it as the tree gate
 * judges its source.
 *
 * @param entry - The file's path inside the tarball.
 * @param packageRel - The package folder, relative to the repository root.
 * @returns The file's path from the repository root.
 */
export function repoPathOf(entry: string, packageRel: string): string {
  return ROOT_COPIES.has(entry)
    ? entry
    : `${packageRel}/${entry}`;
}

function textOf(bytes: Uint8Array): string | null {
  return bytes.subarray(0, BINARY_PROBE).includes(0)
    ? null
    : new TextDecoder().decode(bytes);
}

/**
 * Whether a finding is one of the reviewed exceptions. The privacy gate
 * matches them the same way in its own `isAllowed`, which it does not
 * export: the rule, the sha256 of the evidence, and the path glob.
 */
function isAllowed(path: string, finding: Finding, allowed: readonly Allowance[]): boolean {
  return allowed.some((allowance) => allowance.rule === finding.rule
    && allowance.sha256 === sha256(finding.evidence)
    && new Bun.Glob(allowance.path).match(path));
}

/**
 * One report line. A banned term's evidence is its label, so it is shown;
 * every other rule's evidence is the private value itself (the address,
 * the home path, the email), so the line names the place and the rule
 * only, and stays safe to print in a public CI log.
 */
function reportLine(where: string, finding: Finding): string {
  return finding.rule === 'banned-term'
    ? `${where}  ${finding.rule}  ${finding.evidence}`
    : `${where}  ${finding.rule}`;
}

function privacyIn(source: string, path: string, config: PrivacyConfig): Finding[] {
  return scan(path, source, config.banned).filter((finding) => !isAllowed(path, finding, config.allow));
}

function hex(code: number): string {
  return `0x${code.toString(16).padStart(2, '0')}`;
}

function contentFindings(file: ShippedFile, path: string, shown: string, config: PrivacyConfig): string[] {
  const text = textOf(file.bytes);
  if (text === null || ARCHIVE.test(file.entry)) {
    return [`${shown}  unreadable  a binary file or an archive, which no privacy rule can read`];
  }
  const privacy = privacyIn(text, path, config).map((finding) => reportLine(`${shown}:${finding.line}`, finding));
  if (!isScannable(path)) return privacy;
  const bytes = [...scanBuffer(file.entry, Buffer.from(file.bytes)), ...scanText(file.entry, text)]
    .map((finding) => `${shown}:${finding.line}:${finding.column}  control-byte  ${hex(finding.byte)}`);
  return [...privacy, ...bytes];
}

/**
 * The privacy and control-byte findings in what a tarball ships, one
 * report line each, for each file's name and its content. A line names
 * the file, the line and the rule. A banned term is named by its label,
 * no line spells a matched value, and a file whose name holds a finding
 * is named by its place in the list instead. A binary file or an archive
 * is a finding of its own, because no rule can read inside it.
 *
 * @param files - The tarball's files.
 * @param packageRel - The package folder, relative to the repository root.
 * @param config - The repository's privacy config: banned terms and reviewed exceptions.
 * @returns The report lines; empty when the tarball is clean.
 */
export function shippedFindings(files: readonly ShippedFile[], packageRel: string, config: PrivacyConfig): string[] {
  return files.flatMap((file, index) => {
    const path = repoPathOf(file.entry, packageRel);
    const namePrivacy = privacyIn(file.entry, path, config);
    const nameBytes = scanText(file.entry, file.entry);
    const shown = namePrivacy.length + nameBytes.length === 0
      ? file.entry
      : `file ${index + 1} of ${files.length} (name withheld)`;
    return [
      ...namePrivacy.map((finding) => reportLine(`${shown} (file name)`, finding)),
      ...nameBytes.map((finding) => `${shown} (file name)  control-byte  ${hex(finding.byte)}`),
      ...contentFindings(file, path, shown, config),
    ];
  });
}

/**
 * Reads every file a tarball holds, by unpacking it into a scratch folder.
 *
 * @param tarball - Path of the `.tgz` to read.
 * @returns Each file, with its path inside the tarball.
 */
export function readShippedFiles(tarball: string): ShippedFile[] {
  const dir = mkdtempSync(join(tmpdir(), 'ship-scan-'));
  try {
    const proc = Bun.spawnSync(['tar', '-xzf', tarball, '-C', dir], { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
    if (proc.exitCode !== 0) {
      throw new Error(`tar -xzf ${tarball} exited ${proc.exitCode}: ${proc.stderr.toString().trim()}`);
    }
    const root = join(dir, 'package');
    return [...new Bun.Glob('**/*').scanSync({ cwd: root, dot: true, onlyFiles: true })]
      .map((entry) => ({ entry, bytes: new Uint8Array(readFileSync(join(root, entry))) }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Judges a packed tarball by the repository's config. Reading fewer
 * files than the tarball lists throws, so a file the unpack missed can
 * never pass as clean.
 *
 * @param tarball - Path of the packed `.tgz`.
 * @param packageDir - The package folder it was packed from.
 * @param root - The repository root, which holds `.privacy-gate.json`.
 * @param listed - How many files the tarball lists.
 * @returns The report lines; empty when the tarball is clean.
 */
export function scanTarball(tarball: string, packageDir: string, root: string, listed: number): string[] {
  const files = readShippedFiles(tarball);
  if (files.length !== listed) {
    throw new Error(`read ${files.length} files from ${tarball}, which lists ${listed}`);
  }
  return shippedFindings(files, relative(root, packageDir), readPrivacyConfig(root));
}
