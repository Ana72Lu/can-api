import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const cache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;
const STEAM_LANGUAGE = 'brazilian';
const STEAM_COUNTRY = 'br';

const FEATURE_RULES = [
  // Modos de jogo
  ['single-player', '2'],
  ['multiplayer', '1'],
  ['mmo', '20'],
  ['pvp', '49'],
  ['online-pvp', '36'],
  ['lan-pvp', '47'],
  ['split-screen-pvp', '37'],
  ['co-op', '9'],
  ['online-co-op', '38'],
  ['lan-co-op', '48'],
  ['split-screen-co-op', '39'],
  ['split-screen', '24'],
  ['cross-platform-multiplayer', '27'],

  // Controle
  ['controller-enabled', '18'],
  ['full-controller-support', '28'],

  // Recursos Steam
  ['achievements', '22'],
  ['cloud-saves', '23'],
  ['leaderboards', '25'],
  ['trading-cards', '29'],
  ['steam-workshop', '30'],
  ['steam-china-workshop', '51'],
  ['family-sharing', '62'],
  ['remote-play-phone', '41'],
  ['remote-play-tablet', '42'],
  ['remote-play-tv', '43'],
  ['remote-play-together', '44'],
  ['async-game-notifications', '32'],
  ['steam-timeline', '63'],

  // Recursos adicionais
  ['vac-enabled', '8'],
  ['steam-statistics', '15'],
  ['source-sdk', '16'],
  ['level-editor', '17'],
  ['commentary', '14'],
  ['in-app-purchases', '35'],
  ['high-quality-audio', '50'],
  ['hdr', '61'],

  // Realidade virtual
  ['vr-support', '31'],
  ['vr-supported', '53'],
  ['vr-only', '54'],
  ['tracked-motion-controller', '52'],
  ['steamvr-collectibles', '40'],
];

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(12000),
    headers: {
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    throw new HttpError(
      502,
      `Serviço externo respondeu com HTTP ${response.status}.`,
    );
  }

  return response.json();
}

function getCached(key) {
  const entry = cache.get(key);

  if (!entry || Date.now() - entry.createdAt > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }

  return entry.value;
}

function setCached(key, value) {
  cache.set(key, {
    value,
    createdAt: Date.now(),
  });

  return value;
}

async function getCheapSharkDeals({
  page = 0,
  pageSize = 60,
  search = '',
  onSale = true,
} = {}) {
  const params = new URLSearchParams({
    storeID: '1',
    pageNumber: String(page),
    pageSize: String(Math.min(60, Math.max(1, pageSize))),
    sortBy: 'DealRating',
    onSale: onSale ? '1' : '0',
  });

  if (search) {
    params.set('title', search);
  }

  const cacheKey = `deals:${params.toString()}`;
  const cached = getCached(cacheKey);

  if (cached) return cached;

  const deals = await fetchJson(
    `${env.cheapsharkBaseUrl}/deals?${params}`,
    {
      headers: {
        'User-Agent': env.cheapsharkUserAgent,
      },
    },
  );

  return setCached(cacheKey, deals);
}

async function fetchCheapSharkDealsByAppId(appId) {
  const params = new URLSearchParams({
    steamAppID: String(appId),
    pageSize: '60',
    onSale: '0',
    sortBy: 'Reviews',
  });

  return fetchJson(
    `${env.cheapsharkBaseUrl}/deals?${params}`,
    {
      headers: {
        'User-Agent': env.cheapsharkUserAgent,
      },
    },
  );
}

async function fetchCheapSharkDealsByTitle(title) {
  if (!title) return [];

  const params = new URLSearchParams({
    title,
    pageNumber: '0',
    pageSize: '60',
    sortBy: 'Reviews',
    onSale: '0',
  });

  return fetchJson(
    `${env.cheapsharkBaseUrl}/deals?${params}`,
    {
      headers: {
        'User-Agent': env.cheapsharkUserAgent,
      },
    },
  );
}

async function getCheapSharkDealBySteamAppId(appId, title = '') {
  if (!appId || !/^\d+$/.test(String(appId))) {
    return null;
  }

  const cacheKey = `deal:steam:v2:${appId}`;
  const cached = getCached(cacheKey);

  if (cached) return cached;

  let deals = [];

  try {
    const result = await fetchCheapSharkDealsByAppId(appId);
    deals = Array.isArray(result) ? result : [];
  } catch {
    // A busca pelo título será tentada caso a consulta pelo App ID falhe.
  }

  let matchingDeals = deals.filter(
    (item) => String(item.steamAppID) === String(appId),
  );

  if (matchingDeals.length === 0 && title) {
    try {
      const result = await fetchCheapSharkDealsByTitle(title);
      const titleDeals = Array.isArray(result) ? result : [];

      matchingDeals = titleDeals.filter(
        (item) => String(item.steamAppID) === String(appId),
      );
    } catch {
      // Os detalhes da Steam continuam disponíveis sem a CheapShark.
    }
  }

  const dealsWithReviews = matchingDeals.filter((item) => {
    const ratingPercent = numberOrNull(item.steamRatingPercent);
    const ratingCount = numberOrNull(item.steamRatingCount);

    return (
      ratingPercent !== null &&
      ratingCount !== null &&
      ratingCount > 0
    );
  });

  const deal =
    dealsWithReviews.find(
      (item) => String(item.storeID) === '1',
    ) ||
    dealsWithReviews[0] ||
    matchingDeals.find(
      (item) => String(item.storeID) === '1',
    ) ||
    matchingDeals[0] ||
    null;

  if (!deal) return null;

  return setCached(cacheKey, deal);
}

async function getSteamAppDetails(appId) {
  if (!appId || !/^\d+$/.test(String(appId))) {
    return null;
  }

  const cacheKey = `steam:${appId}`;
  const cached = getCached(cacheKey);

  if (cached) return cached;

  const params = new URLSearchParams({
    appids: String(appId),
    cc: STEAM_COUNTRY,
    l: STEAM_LANGUAGE,
  });

  const result = await fetchJson(
    `${env.steamStoreBaseUrl}/appdetails?${params}`,
  );

  const app = result?.[appId];

  if (!app?.success || !app.data) {
    return null;
  }

  return setCached(cacheKey, app.data);
}

function cleanHtml(value = '') {
  return String(value)
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(p|h[1-6]|li|div)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeDate(value) {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  const rawValue = String(value).trim();

  if (!rawValue) return '';

  const numeric = /^\d+$/.test(rawValue)
    ? Number(rawValue)
    : null;

  if (numeric !== null) {
    const timestamp =
      numeric < 1_000_000_000_000
        ? numeric * 1000
        : numeric;

    const parsedTimestamp = new Date(timestamp);

    return Number.isNaN(parsedTimestamp.getTime())
      ? ''
      : parsedTimestamp.toISOString().slice(0, 10);
  }

  const months = {
    jan: '01',
    january: '01',
    janeiro: '01',
    fev: '02',
    feb: '02',
    february: '02',
    fevereiro: '02',
    mar: '03',
    march: '03',
    marco: '03',
    abr: '04',
    apr: '04',
    april: '04',
    abril: '04',
    mai: '05',
    may: '05',
    maio: '05',
    jun: '06',
    june: '06',
    junho: '06',
    jul: '07',
    july: '07',
    julho: '07',
    ago: '08',
    aug: '08',
    august: '08',
    agosto: '08',
    set: '09',
    sep: '09',
    september: '09',
    setembro: '09',
    out: '10',
    oct: '10',
    october: '10',
    outubro: '10',
    nov: '11',
    november: '11',
    novembro: '11',
    dez: '12',
    dec: '12',
    december: '12',
    dezembro: '12',
  };

  const normalizedValue = rawValue
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/,/g, '')
    .replace(/\./g, '')
    .trim();

  const validateDate = (year, month, day) => {
    const isoDate = `${year}-${month}-${String(day).padStart(2, '0')}`;
    const parsed = new Date(`${isoDate}T00:00:00.000Z`);

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== isoDate
    ) {
      return '';
    }

    return isoDate;
  };

  const dayFirstSlashDate = normalizedValue.match(
    /^(\d{1,2})\/([a-z]+)\/(\d{4})$/,
  );

  if (dayFirstSlashDate) {
    const [, day, rawMonth, year] = dayFirstSlashDate;
    const month = months[rawMonth];

    if (month) {
      return validateDate(year, month, day);
    }
  }

  const dayFirstDate = normalizedValue.match(
    /^(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+)?(\d{4})$/,
  );

  if (dayFirstDate) {
    const [, day, rawMonth, year] = dayFirstDate;
    const month = months[rawMonth];

    if (month) {
      return validateDate(year, month, day);
    }
  }

  const monthFirstDate = normalizedValue.match(
    /^([a-z]+)\s+(\d{1,2})\s+(\d{4})$/,
  );

  if (monthFirstDate) {
    const [, rawMonth, day, year] = monthFirstDate;
    const month = months[rawMonth];

    if (month) {
      return validateDate(year, month, day);
    }
  }

  const parsed = new Date(rawValue);

  return Number.isNaN(parsed.getTime())
    ? ''
    : parsed.toISOString().slice(0, 10);
}

function mapGenres(steam) {
  const genres = Array.isArray(steam?.genres)
    ? steam.genres
    : [];

  return genres
    .filter(
      (genre) =>
        genre?.id != null &&
        genre?.description,
    )
    .map((genre) => ({
      id: String(genre.id),
      name: String(genre.description).trim(),
    }));
}

function mapCategories(steam) {
  const categories = Array.isArray(steam?.categories)
    ? steam.categories
    : [];

  return categories
    .filter(
      (category) =>
        category?.id != null &&
        category?.description,
    )
    .map((category) => ({
      id: String(category.id),
      name: String(category.description).trim(),
    }));
}

function getSteamCategories(steam) {
  return Array.isArray(steam?.categories)
    ? steam.categories
    : [];
}

function mapPlatforms(steam) {
  const platforms = steam?.platforms || {};

  return [
    platforms.windows ? 'windows' : null,
    platforms.mac ? 'macos' : null,
    platforms.linux ? 'linux' : null,
  ].filter(Boolean);
}

function mapFeatures(steam) {
  const categories = getSteamCategories(steam);

  const categoryIds = new Set(
    categories
      .filter((category) => category?.id != null)
      .map((category) => String(category.id)),
  );

  return FEATURE_RULES
    .filter(([, categoryId]) => categoryIds.has(categoryId))
    .map(([id]) => id);
}

function mapAccessibilityFeatures(steam = {}) {
  const categories = getSteamCategories(steam);

  const categoryIds = new Set(
    categories
      .filter((category) => category?.id != null)
      .map((category) => String(category.id)),
  );

  const accessibilityRules = [
    // Gameplay
    { id: 'adjustable-difficulty', categoryId: '78' },
    { id: 'save-anytime', categoryId: '79' },

    // Visual
    { id: 'adjustable-text-size', categoryId: '64' },
    { id: 'subtitle-options', categoryId: '65' },
    { id: 'captions', categoryId: '13' },
    { id: 'color-alternatives', categoryId: '66' },
    { id: 'camera-comfort', categoryId: '67' },
    { id: 'playable-without-vision', categoryId: '81' },
    { id: 'contrast-controls', categoryId: '82' },

    // Audio
    { id: 'custom-volume-controls', categoryId: '68' },
    { id: 'stereo-sound', categoryId: '69' },
    { id: 'surround-sound', categoryId: '70' },
    { id: 'narrated-game-menus', categoryId: '71' },

    // Input
    { id: 'no-quick-time-events', categoryId: '74' },
    { id: 'keyboard-only', categoryId: '75' },
    { id: 'mouse-only', categoryId: '76' },
    { id: 'touch-only', categoryId: '77' },
    { id: 'chat-speech-to-text', categoryId: '72' },
    { id: 'chat-text-to-speech', categoryId: '73' },
    { id: 'playable-at-own-pace', categoryId: '80' },
  ];

  return accessibilityRules
    .filter(({ categoryId }) => categoryIds.has(categoryId))
    .map(({ id }) => id);
}

function mapTags(steam) {
  const genres = mapGenres(steam);
  const categories = mapCategories(steam);

  return [
    ...new Set([
      ...genres.map((genre) => genre.name),
      ...categories.map((category) => category.name),
    ]),
  ];
}

function mapLanguages(steam) {
  const supported = String(steam?.supported_languages || '');

  if (!supported) return [];

  const languageList = supported.split(/<br\s*\/?\s*>/i)[0];

  return languageList
    .split(',')
    .map((raw) => {
      const hasAudio = /\*/.test(raw);

      const language = cleanHtml(raw)
        .replace(/\*/g, '')
        .trim();

      if (!language) return null;

      return {
        language,
        hasInterface: null,
        hasAudio: hasAudio ? true : null,
        hasSubtitles: null,
      };
    })
    .filter(Boolean);
}

function splitRequirementSections(requirements = '') {
  const text = String(requirements || '');

  const minimumPattern =
    /<(?:strong|b)>\s*(?:Minimums?|Mínimos?|Mínimo)\s*:?\s*<\/(?:strong|b)>/i;

  const recommendedPattern =
    /<(?:strong|b)>\s*(?:Recommended|Recomendados?|Recomendado)\s*:?\s*<\/(?:strong|b)>/i;

  const minimumMatch = minimumPattern.exec(text);
  const recommendedMatch = recommendedPattern.exec(text);

  if (!minimumMatch && !recommendedMatch) {
    return {
      minimum: text,
      recommended: '',
    };
  }

  const minimumStart = minimumMatch
    ? minimumMatch.index + minimumMatch[0].length
    : null;

  const recommendedStart = recommendedMatch
    ? recommendedMatch.index + recommendedMatch[0].length
    : null;

  let minimum = '';
  let recommended = '';

  if (minimumMatch) {
    const minimumEnd =
      recommendedMatch &&
      recommendedMatch.index > minimumMatch.index
        ? recommendedMatch.index
        : text.length;

    minimum = text
      .slice(minimumStart, minimumEnd)
      .trim();
  }

  if (recommendedMatch) {
    recommended = text
      .slice(recommendedStart)
      .trim();
  }

  return {
    minimum,
    recommended,
  };
}

function getRequirementSections(requirements) {
  if (!requirements) {
    return {
      minimum: '',
      recommended: '',
    };
  }

  const minimumSource =
    typeof requirements === 'string'
      ? requirements
      : requirements.minimum || '';

  const recommendedSource =
    typeof requirements === 'string'
      ? ''
      : requirements.recommended || '';

  const minimumSections = splitRequirementSections(
    minimumSource,
  );

  const recommendedSections = splitRequirementSections(
    recommendedSource,
  );

  return {
    minimum: minimumSections.minimum,

    recommended:
      recommendedSections.recommended ||
      recommendedSections.minimum ||
      minimumSections.recommended,
  };
}

function mapRequirement(requirementsText = '') {
  return cleanHtml(requirementsText);
}

function mapReviewSummary(deal) {
  const positivePercent = numberOrNull(
    deal?.steamRatingPercent,
  );

  const totalReviews = numberOrNull(
    deal?.steamRatingCount,
  );

  if (
    positivePercent === null ||
    totalReviews === null ||
    totalReviews <= 0
  ) {
    return null;
  }

  return {
    positivePercent,
    totalReviews,
  };
}

function mapDejusRating(steam) {
  const dejus = steam?.ratings?.dejus;

  if (!dejus) {
    return {
      ageRating: null,
      ageRatingDescriptors: [],
    };
  }

  const rating = dejus.rating;

  const descriptors = Array.isArray(dejus.descriptors)
    ? dejus.descriptors
    : String(dejus.descriptors || '')
        .split(/\n|,|;/)
        .map((item) => item.trim())
        .filter(Boolean);

  return {
    ageRating:
      rating !== undefined &&
      rating !== null &&
      String(rating).trim()
        ? String(rating).trim()
        : null,

    ageRatingDescriptors: descriptors,
  };
}

function mapGameSummary(deal = {}, steam = null) {
  const steamPrice = steam?.price_overview;

  const hasSteamPrice = Boolean(
    steamPrice &&
    steamPrice.currency === 'BRL' &&
    numberOrNull(steamPrice.final) !== null,
  );

  const cheapSharkDiscount = numberOrNull(deal?.savings);
  const steamDiscount = numberOrNull(
    steamPrice?.discount_percent,
  );

  const isFree = Boolean(steam?.is_free);

  const discountPercent = isFree
    ? 0
    : hasSteamPrice
      ? (steamDiscount ?? 0)
      : cheapSharkDiscount === null
        ? 0
        : Math.round(cheapSharkDiscount);

  const price = isFree
    ? {
        current: 0,
        original: 0,
        currency: 'BRL',
        discountPercent: 0,
        isOnSale: false,
        formattedCurrent: 'Gratuito',
        formattedOriginal: null,
        source: 'steam',
      }
    : hasSteamPrice
      ? {
          current: steamPrice.final / 100,
          original: steamPrice.initial / 100,
          currency: steamPrice.currency,
          discountPercent,
          isOnSale: discountPercent > 0,
          formattedCurrent: steamPrice.final_formatted,
          formattedOriginal: steamPrice.initial_formatted,
          source: 'steam',
        }
      : {
          current: numberOrNull(deal?.salePrice),
          original: numberOrNull(deal?.normalPrice),
          currency: 'USD',
          discountPercent,
          isOnSale: discountPercent > 0,
          formattedCurrent: null,
          formattedOriginal: null,
          source: 'cheapshark',
        };

  const title = steam?.name || deal?.title || '';

  const appId =
    deal?.steamAppID ||
    steam?.steam_appid ||
    null;

  const imageUrl =
    steam?.header_image ||
    deal?.thumb ||
    null;

  const developers = steam?.developers || [];
  const publishers = steam?.publishers || [];

  const steamReleaseDate = normalizeDate(
    steam?.release_date?.date,
  );

  const cheapSharkReleaseDate = normalizeDate(
    deal?.releaseDate,
  );

  const releaseDate = steamReleaseDate || cheapSharkReleaseDate;

  return {
    id: String(appId || deal?.gameID || ''),
    steamAppId: appId ? String(appId) : null,

    slug: String(title || deal?.gameID || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),

    title,
    shortDescription: steam?.short_description || '',
    developer: developers[0] || '',
    releaseDate,

    genres: mapGenres(steam),

    // Steam é priorizada quando retorna um preço em BRL (cc=br).
    // O campo final da Steam já está em centavos de BRL.
    // Se a Steam não fornecer um preço em BRL, utiliza-se a CheapShark.
    // A CheapShark retorna valores decimais, que são multiplicados por 100.
    // O valor é armazenado em centavos da moeda indicada em price.currency.
    // Não convertemos valores em USD para BRL sem uma cotação definida.
    priceInCents: isFree
      ? 0
      : hasSteamPrice && steamPrice.currency === 'BRL'
        ? Number(steamPrice.final)
        : numberOrNull(deal?.salePrice) !== null
          ? Math.round(Number(deal.salePrice) * 100)
          : null,

    discountPercent,
    coverImageUrl: imageUrl,
    isFeatured: false,

    // Combina gêneros e categorias da Steam para compor as tags.
    tags: mapTags(steam),

    reviewSummary: mapReviewSummary(deal),
    publisher: publishers[0] || '',

    screenshotUrls: (steam?.screenshots || [])
      .map((item) => item.path_full)
      .filter(Boolean),

    // Mantidos para compatibilidade com clientes que utilizavam o contrato anterior.
    imageUrl,
    thumbnailUrl:
      deal?.thumb ||
      steam?.capsule_image ||
      null,

    price,

    steamUrl: appId
      ? `https://store.steampowered.com/app/${appId}/`
      : null,
  };
}

function mapGameDetails(deal = {}, steam = null) {
  const summary = mapGameSummary(deal, steam);

  const descriptionHtml =
    steam?.about_the_game ||
    steam?.detailed_description ||
    '';

  const description = cleanHtml(descriptionHtml);

  const pcRequirementSections = getRequirementSections(
    steam?.pc_requirements,
  );
  
  const macRequirementSections = getRequirementSections(
    steam?.mac_requirements,
  );
  
  const linuxRequirementSections = getRequirementSections(
    steam?.linux_requirements,
  );

  const contentDescriptors = (
    steam?.content_descriptors?.ids || []
  ).map(String);

  const dejusRating = mapDejusRating(steam);

  const screenshots = (steam?.screenshots || []).map(
    (item) => ({
      id: item.id,
      url: item.path_full,
      thumbnailUrl: item.path_thumbnail,
    }),
  );

  return {
    ...summary,

    aboutSections: description
      ? [
          {
            title: 'Sobre o jogo',
            text: description,
          },
        ]
      : [],

    platforms: mapPlatforms(steam),
    features: mapFeatures(steam),
    accessibilityFeatures: mapAccessibilityFeatures(steam),
    languages: mapLanguages(steam),

    ageRating: dejusRating.ageRating,
    ageRatingDescriptors: dejusRating.ageRatingDescriptors,

    // Requisitos do Windows/PC.
    minimumWindowsRequirements: mapRequirement(
      pcRequirementSections.minimum,
    ),

    recommendedWindowsRequirements: mapRequirement(
      pcRequirementSections.recommended,
    ),

    // Requisitos do macOS.
    minimumMacRequirements: mapRequirement(
      macRequirementSections.minimum,
    ),

    recommendedMacRequirements: mapRequirement(
      macRequirementSections.recommended,
    ),

    // Requisitos do Linux.
    minimumLinuxRequirements: mapRequirement(
      linuxRequirementSections.minimum,
    ),

    recommendedLinuxRequirements: mapRequirement(
      linuxRequirementSections.recommended,
    ),

    description,
    descriptionHtml,

    // Preserva os IDs e as descrições originais das categorias Steam.
    categories: mapCategories(steam),

    screenshots,

    images: {
      header: steam?.header_image || null,
      capsule: steam?.capsule_image || null,
      capsuleSmall: steam?.capsule_imagev5 || null,
      background: steam?.background || null,
      backgroundRaw: steam?.background_raw || null,
    },

    // required_age da Steam é mantido separado da classificação DEJUS.
    ageRatingSteam: {
      requiredAge: numberOrNull(steam?.required_age),
      contentDescriptorIds: contentDescriptors,
    },

    reviews: {
      steamRatingText: deal?.steamRatingText || null,
      steamRatingPercent: numberOrNull(
        deal?.steamRatingPercent,
      ),
      steamRatingCount: numberOrNull(
        deal?.steamRatingCount,
      ),
      metacriticScore: numberOrNull(
        deal?.metacriticScore,
      ),
      metacriticUrl: deal?.metacriticLink
        ? new URL(
          deal.metacriticLink,
          'https://www.metacritic.com',
        ).toString()
        : null,
    },

    deal: {
      dealId: deal?.dealID || null,
      gameId: deal?.gameID || null,
      storeId: deal?.storeID || null,
      savingsPercent: numberOrNull(deal?.savings),

      redirectUrl: deal?.dealID
        ? `https://www.cheapshark.com/redirect?dealID=${deal.dealID}`
        : null,
    },

    developers: steam?.developers || [],
    publishers: steam?.publishers || [],
  };
}

async function enrichDeal(deal) {
  try {
    const steam = await getSteamAppDetails(deal.steamAppID);

    return mapGameSummary(deal, steam);
  } catch {
    // A listagem continua disponível se a Steam falhar temporariamente.
    return mapGameSummary(deal, null);
  }
}

export async function listGames(options = {}) {
  const deals = await getCheapSharkDeals(options);

  return Promise.all(
    deals.map(enrichDeal),
  );
}

export async function getGameByIdOrSlug(identifier) {
  if (/^\d+$/.test(identifier)) {
    const steam = await getSteamAppDetails(identifier);

    if (steam) {
      let cheapSharkDeal = null;

      try {
        cheapSharkDeal = await getCheapSharkDealBySteamAppId(
          identifier,
          steam.name,
        );
      } catch {
        // Sem dados da CheapShark, não preenchemos avaliações com valores estimados.
      }

      return mapGameDetails(
        {
          ...(cheapSharkDeal || {}),

          steamAppID: identifier,
          title: steam.name,
          thumb: steam.header_image,

          salePrice: cheapSharkDeal?.salePrice || '',
          normalPrice: cheapSharkDeal?.normalPrice || '',
          savings: cheapSharkDeal?.savings || '0',
        },
        steam,
      );
    }
  }

  const deals = await getCheapSharkDeals({
    page: 0,
    pageSize: 60,
    search: identifier,
    onSale: false,
  });

  const deal = deals.find(
    (item) =>
      String(item.steamAppID) === identifier ||
      String(item.title).toLowerCase() === identifier.toLowerCase() ||
      String(item.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-') === identifier.toLowerCase(),
  );

  if (!deal) return null;

  try {
    const steam = await getSteamAppDetails(deal.steamAppID);

    return mapGameDetails(deal, steam);
  } catch {
    return mapGameDetails(deal, null);
  }
}
