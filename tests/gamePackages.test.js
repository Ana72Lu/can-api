import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';

// A pasta de pacotes é lida do ambiente quando a API carrega, então ela é
// preparada antes de importar o app.
const packagesDir = mkdtempSync(path.join(tmpdir(), 'can-packages-'));
const packageBytes = randomBytes(4096);
const demoPackageBytes = randomBytes(2048);
writeFileSync(path.join(packagesDir, 'game-with-package.zip'), packageBytes);
writeFileSync(path.join(packagesDir, 'demo.zip'), demoPackageBytes);
const manifest = [
  {
    gameId: 'game-with-package',
    title: 'Jogo com instalador',
    version: '1.0',
    platform: 'windows-x64',
    file: 'game-with-package.zip',
    executable: 'Jogo.exe',
  },
  {
    gameId: 'game-without-file',
    title: 'Jogo sem arquivo',
    version: '1.0',
    platform: 'windows-x64',
    file: 'missing.zip',
    executable: 'Jogo.exe',
  },
  {
    gameId: '*',
    title: 'Jogo de demonstração',
    version: '2.0',
    platform: 'windows-x64',
    file: 'demo.zip',
    executable: 'Demo.exe',
  },
];
const manifestPath = path.join(packagesDir, 'packages.json');
writeFileSync(manifestPath, JSON.stringify(manifest));
process.env.GAME_PACKAGES_DIR = packagesDir;
const { default: app } = await import('../src/app.js');

function readBinary(response, callback) {
  const chunks = [];
  response.on('data', (chunk) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function signInWithGames(gameIds) {
  const suffix = randomBytes(4).toString('hex');
  const email = `packages-${suffix}@example.com`;
  await request(app)
    .post('/api/users')
    .send({
      fullName: 'Packages Test',
      nickname: `pkg_${suffix}`,
      birthDate: '2000-01-15',
      address: 'Rua de Teste, 10',
      email,
      password: 'CanGames123',
    })
    .expect(201);
  const login = await request(app)
    .post('/api/sessions')
    .send({ email, password: 'CanGames123' })
    .expect(200);
  const auth = { Authorization: `Bearer ${login.body.data.token}` };
  if (gameIds.length) {
    for (const id of gameIds) {
      await request(app)
        .post('/api/cart')
        .set(auth)
        .send({ game: { id, title: id, priceInCents: 0, price: { currency: 'BRL' } } })
        .expect(201);
    }
    await request(app)
      .post('/api/orders')
      .set(auth)
      .send({ gameIds, paymentMethod: 'pix' })
      .expect(201);
  }
  return auth;
}

describe('game packages', () => {
  let ownerAuth;
  let visitorAuth;

  beforeAll(async () => {
    ownerAuth = await signInWithGames(['game-with-package', 'game-without-file', 'witcher-3']);
    visitorAuth = await signInWithGames([]);
  });

  afterAll(() => rmSync(packagesDir, { recursive: true, force: true }));

  it('requires a session', async () => {
    await request(app).get('/api/library/packages').expect(401);
    await request(app).get('/api/library/game-with-package/package').expect(401);
  });

  it('lists the own package of a game, or the demo one for any other owned game', async () => {
    const response = await request(app).get('/api/library/packages').set(ownerAuth).expect(200);

    expect(response.body.data).toEqual([
      {
        gameId: 'game-with-package',
        title: 'Jogo com instalador',
        version: '1.0',
        platform: 'windows-x64',
        executable: 'Jogo.exe',
        fileName: 'game-with-package.zip',
        sizeInBytes: packageBytes.length,
        sha256: createHash('sha256').update(packageBytes).digest('hex'),
      },
      // O instalador próprio listado sem arquivo não cai no de demonstração.
      {
        gameId: 'witcher-3',
        title: 'Jogo de demonstração',
        version: '2.0',
        platform: 'windows-x64',
        executable: 'Demo.exe',
        fileName: 'demo.zip',
        sizeInBytes: demoPackageBytes.length,
        sha256: createHash('sha256').update(demoPackageBytes).digest('hex'),
      },
    ]);
  });

  it('lists nothing for games the person does not own', async () => {
    const response = await request(app).get('/api/library/packages').set(visitorAuth).expect(200);

    expect(response.body.data).toEqual([]);
  });

  it('sends the package file to the owner', async () => {
    const response = await request(app)
      .get('/api/library/game-with-package/package')
      .set(ownerAuth)
      .buffer(true)
      .parse(readBinary)
      .expect(200);

    expect(response.headers['content-disposition']).toContain('game-with-package.zip');
    expect(Number(response.headers['content-length'])).toBe(packageBytes.length);
    expect(Buffer.compare(response.body, packageBytes)).toBe(0);
  });

  it('sends the demo package for an owned game without its own package', async () => {
    const response = await request(app)
      .get('/api/library/witcher-3/package')
      .set(ownerAuth)
      .buffer(true)
      .parse(readBinary)
      .expect(200);

    expect(response.headers['content-disposition']).toContain('demo.zip');
    expect(Buffer.compare(response.body, demoPackageBytes)).toBe(0);
  });

  it('refuses the download to someone who did not buy the game', async () => {
    for (const gameId of ['game-with-package', 'witcher-3']) {
      const response = await request(app)
        .get(`/api/library/${gameId}/package`)
        .set(visitorAuth)
        .expect(403);

      expect(response.body.error.message).toBe('Compre o jogo para poder instalá-lo.');
    }
  });

  it('answers 404 when the listed file is missing', async () => {
    await request(app).get('/api/library/game-without-file/package').set(ownerAuth).expect(404);
  });

  it('answers 404 for any game when there is no demo package', async () => {
    writeFileSync(manifestPath, JSON.stringify(manifest.filter((entry) => entry.gameId !== '*')));
    try {
      await request(app).get('/api/library/witcher-3/package').set(ownerAuth).expect(404);
      const response = await request(app).get('/api/library/packages').set(ownerAuth).expect(200);
      expect(response.body.data.map((item) => item.gameId)).toEqual(['game-with-package']);
    } finally {
      writeFileSync(manifestPath, JSON.stringify(manifest));
    }
  });
});
