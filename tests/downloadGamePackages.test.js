import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ChecksumError, downloadGamePackages } from '../scripts/download-game-packages.js';

const packageBytes = randomBytes(8192);
const packageSha256 = createHash('sha256').update(packageBytes).digest('hex');
const silentLog = { info: () => {}, warn: () => {} };

describe('download of game packages', () => {
  let server;
  let baseUrl;
  let packagesDir;

  beforeAll(async () => {
    // Faz o papel da release do GitHub.
    server = createServer((req, res) => {
      if (req.url === '/game.zip') {
        res.writeHead(200, { 'content-type': 'application/zip' });
        res.end(packageBytes);
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    packagesDir = mkdtempSync(path.join(tmpdir(), 'can-download-'));
  });

  afterEach(() => rmSync(packagesDir, { recursive: true, force: true }));

  function writeManifest(entry) {
    writeFileSync(
      path.join(packagesDir, 'packages.json'),
      JSON.stringify([{ file: 'game.zip', ...entry }]),
    );
  }

  it('downloads and checks a missing package', async () => {
    writeManifest({ url: `${baseUrl}/game.zip`, sha256: packageSha256 });

    const results = await downloadGamePackages(packagesDir, { log: silentLog });

    expect(results).toEqual([{ file: 'game.zip', result: 'downloaded' }]);
    expect(Buffer.compare(readFileSync(path.join(packagesDir, 'game.zip')), packageBytes)).toBe(0);
  });

  it('keeps a package that is already in the folder', async () => {
    writeFileSync(path.join(packagesDir, 'game.zip'), 'local');
    writeManifest({ url: `${baseUrl}/game.zip`, sha256: packageSha256 });

    const results = await downloadGamePackages(packagesDir, { log: silentLog });

    expect(results).toEqual([{ file: 'game.zip', result: 'present' }]);
    expect(readFileSync(path.join(packagesDir, 'game.zip'), 'utf8')).toBe('local');
  });

  it('refuses a download whose SHA-256 does not match', async () => {
    writeManifest({ url: `${baseUrl}/game.zip`, sha256: 'a'.repeat(64) });

    await expect(downloadGamePackages(packagesDir, { log: silentLog })).rejects.toBeInstanceOf(
      ChecksumError,
    );
    expect(existsSync(path.join(packagesDir, 'game.zip'))).toBe(false);
    expect(existsSync(path.join(packagesDir, 'game.zip.part'))).toBe(false);
  });

  it('only warns when the download fails, so the API still starts', async () => {
    writeManifest({ url: `${baseUrl}/missing.zip`, sha256: packageSha256 });
    const warnings = [];

    const results = await downloadGamePackages(packagesDir, {
      log: { info: () => {}, warn: (message) => warnings.push(message) },
    });

    expect(results).toEqual([{ file: 'game.zip', result: 'missing' }]);
    expect(warnings[0]).toContain('HTTP 404');
    expect(existsSync(path.join(packagesDir, 'game.zip'))).toBe(false);
  });
});
