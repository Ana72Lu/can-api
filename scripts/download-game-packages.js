// Baixa os pacotes de jogos do catálogo (games-distros/packages.json) que ainda
// não estão na pasta. Eles passam do limite de 100 MB do Git, então ficam numa
// release do GitHub; o "sha256" do catálogo confere cada download.
//
// Roda no build da imagem Docker e também à mão: npm run packages:download
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

export class ChecksumError extends Error {}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

function calculateSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(filePath)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}

async function downloadPackage(entry, packagesDir, log) {
  const fileName = path.basename(String(entry.file || ''));
  const target = path.join(packagesDir, fileName);
  if (await exists(target)) {
    log.info(`${fileName}: já está na pasta.`);
    return 'present';
  }
  if (!entry.url) {
    log.warn(`${fileName}: o catálogo não tem "url"; coloque o arquivo na pasta à mão.`);
    return 'missing';
  }

  // Baixa num .part e só renomeia depois de conferir: um download pela metade
  // nunca é servido como pacote.
  const partialPath = `${target}.part`;
  try {
    const response = await fetch(entry.url);
    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status}`);
    }
    await pipeline(Readable.fromWeb(response.body), createWriteStream(partialPath));
  } catch (error) {
    await rm(partialPath, { force: true });
    log.warn(`${fileName}: não foi possível baixar de ${entry.url} (${error.message}).`);
    return 'missing';
  }

  const checksum = await calculateSha256(partialPath);
  if (entry.sha256 && checksum !== String(entry.sha256).toLowerCase()) {
    await rm(partialPath, { force: true });
    throw new ChecksumError(
      `${fileName}: o SHA-256 não confere (esperado ${entry.sha256}, veio ${checksum}).`,
    );
  }
  await rename(partialPath, target);
  log.info(`${fileName}: baixado e conferido.`);
  return 'downloaded';
}

/**
 * Baixa o que falta. Uma falha de rede só gera um aviso (a API sobe sem o
 * pacote, e o app mostra "Tentar de novo"); um SHA-256 diferente lança
 * ChecksumError, porque o arquivo pode ter sido trocado.
 */
export async function downloadGamePackages(packagesDir, { log = console } = {}) {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(path.join(packagesDir, 'packages.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const results = [];
  for (const entry of Array.isArray(manifest) ? manifest : []) {
    results.push({ file: entry.file, result: await downloadPackage(entry, packagesDir, log) });
  }
  return results;
}

const isCommandLine =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCommandLine) {
  const packagesDir =
    process.env.GAME_PACKAGES_DIR || fileURLToPath(new URL('../games-distros', import.meta.url));
  try {
    await downloadGamePackages(packagesDir);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
