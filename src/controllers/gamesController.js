import { listGames, getGameByIdOrSlug } from '../services/externalGamesService.js';
import { HttpError } from '../utils/httpError.js';

function normalizeGenre(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function getGames(req, res) {
  const page = Math.max(0, Number.parseInt(req.query.page, 10) || 0);
  const limit = Math.min(60, Math.max(1, Number.parseInt(req.query.limit, 10) || 60));

  const search = String(req.query.search || '').trim();
  const onSale = req.query.onSale === undefined
    ? true
    : String(req.query.onSale).toLowerCase() !== 'false';

  let games = await listGames({
    page,
    pageSize: limit,
    search,
    onSale,
  });

  if (req.query.genre) {
    const genre = normalizeGenre(req.query.genre);

    games = games.filter((game) =>
      Array.isArray(game.genres) &&
      game.genres.some((item) =>
        normalizeGenre(item.name) === genre ||
        normalizeGenre(item.id) === genre
      )
    );
  }

  if (req.query.sort === 'price-asc') {
    games.sort((a, b) =>
      (a.priceInCents ?? Infinity) - (b.priceInCents ?? Infinity)
    );
  }

  if (req.query.sort === 'discount-desc') {
    games.sort((a, b) =>
      (b.price?.discountPercent ?? 0) -
      (a.price?.discountPercent ?? 0)
    );
  }

  res.json({
    data: games,
    pagination: {
      page,
      limit,
      count: games.length,
    },
    source: ['CheapShark', 'Steam Store'],
  });
}

export async function getGame(req, res) {
  const game = await getGameByIdOrSlug(req.params.identifier);

  if (!game) {
    throw new HttpError(404, 'Jogo não encontrado nas fontes consultadas.');
  }

  res.json({
    data: game,
    source: ['CheapShark', 'Steam Store'],
  });
}
