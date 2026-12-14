import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config();

// Pasta dos pacotes de instalação dos jogos (games-distros, na raiz do projeto).
const defaultGamePackagesDir = fileURLToPath(new URL('../../games-distros', import.meta.url));

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
  jwtSecret: process.env.JWT_SECRET || 'development-only-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cheapsharkBaseUrl: process.env.CHEAPSHARK_BASE_URL || 'https://www.cheapshark.com/api/1.0',
  steamStoreBaseUrl: process.env.STEAM_STORE_BASE_URL || 'https://store.steampowered.com/api',
  cheapsharkUserAgent: process.env.CHEAPSHARK_USER_AGENT || 'CanGamesAPI/1.0',
  // Quantidade de proxies na frente da API. Atrás do Cloudflare Tunnel, o valor é 1 (o cloudflared).
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  // Os pacotes são grandes demais para o Git; em produção, a pasta entra na imagem ou num volume.
  gamePackagesDir: process.env.GAME_PACKAGES_DIR || defaultGamePackagesDir,
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'development-only-change-me') {
  throw new Error('Defina JWT_SECRET no ambiente de produção.');
}
