import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { libraries } from '../data.js';
import { HttpError } from '../utils/httpError.js';

// O catálogo de pacotes é um JSON ao lado dos arquivos. Ele é lido a cada
// pedido para que um pacote novo valha sem reiniciar a API.
const MANIFEST_FILE_NAME = 'packages.json';

// Entrada do catálogo que vale para qualquer jogo comprado sem instalador
// próprio. Os jogos da loja não têm pacote de verdade, então todos instalam o
// mesmo jogo de demonstração (o Mindustry).
const ANY_GAME_ID = '*';

// Calcular o SHA-256 de um pacote de 100 MB leva tempo; o resultado fica
// guardado enquanto o arquivo não mudar de tamanho nem de data.
const checksumCache = new Map();

async function readManifest() {
  try {
    const content = await readFile(path.join(env.gamePackagesDir, MANIFEST_FILE_NAME), 'utf8');
    const entries = JSON.parse(content);
    return Array.isArray(entries) ? entries : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

// Um pacote listado no catálogo, mas sem o arquivo na pasta, não pode ser instalado.
async function locatePackageFile(entry) {
  // basename impede que o catálogo aponte para fora da pasta de pacotes.
  const fileName = path.basename(String(entry.file || ''));
  if (!fileName) return null;
  const filePath = path.join(env.gamePackagesDir, fileName);
  try {
    const fileStats = await stat(filePath);
    return fileStats.isFile() ? { fileName, filePath, fileStats } : null;
  } catch {
    return null;
  }
}

function calculateChecksum(filePath, fileStats) {
  const cached = checksumCache.get(filePath);
  if (cached && cached.modifiedAt === fileStats.mtimeMs && cached.size === fileStats.size) {
    return cached.sha256;
  }
  const sha256 = new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(filePath)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
  checksumCache.set(filePath, { modifiedAt: fileStats.mtimeMs, size: fileStats.size, sha256 });
  sha256.catch(() => checksumCache.delete(filePath));
  return sha256;
}

function ownsGame(userId, gameId) {
  return (libraries.get(userId) || []).some((entry) => entry.gameId === String(gameId));
}

// O instalador próprio do jogo vale mais que o de demonstração. Se o próprio
// estiver listado sem o arquivo, o jogo fica sem instalador.
function findPackageEntry(manifest, gameId) {
  return (
    manifest.find((entry) => String(entry.gameId) === String(gameId)) ??
    manifest.find((entry) => String(entry.gameId) === ANY_GAME_ID)
  );
}

// Só os pacotes dos jogos que a pessoa comprou, com o que o app precisa para
// baixar, conferir e abrir o jogo. "title" é o jogo que o pacote contém.
export async function listInstallablePackages(userId) {
  const manifest = await readManifest();
  const ownedGameIds = (libraries.get(userId) || []).map((entry) => entry.gameId);
  const packages = await Promise.all(
    ownedGameIds.map(async (gameId) => {
      const entry = findPackageEntry(manifest, gameId);
      const packageFile = entry ? await locatePackageFile(entry) : null;
      if (!packageFile) return null;
      return {
        gameId,
        title: entry.title,
        version: String(entry.version),
        platform: entry.platform,
        executable: entry.executable,
        fileName: packageFile.fileName,
        sizeInBytes: packageFile.fileStats.size,
        sha256: await calculateChecksum(packageFile.filePath, packageFile.fileStats),
      };
    }),
  );
  return packages.filter(Boolean);
}

export async function getPackageForDownload(userId, gameId) {
  const entry = findPackageEntry(await readManifest(), gameId);
  const packageFile = entry ? await locatePackageFile(entry) : null;
  if (!packageFile) throw new HttpError(404, 'Este jogo ainda não tem instalador na Can.');
  if (!ownsGame(userId, gameId)) {
    throw new HttpError(403, 'Compre o jogo para poder instalá-lo.');
  }
  return packageFile;
}
