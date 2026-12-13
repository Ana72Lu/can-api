import { describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';

describe('GET /health', () => {
  it('returns the API health status', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        status: 'ok',
        service: 'Can Games API',
      }),
    );
    expect(response.body.timestamp).toBeDefined();
  });
});

describe('POST /api/sessions', () => {
  async function createLoginUser() {
    const suffix = Date.now();
    const email = `login-${suffix}@example.com`;
    const password = 'CanGames123';

    await request(app)
      .post('/api/users')
      .send({
        fullName: 'Login Test',
        nickname: `login${String(suffix).slice(-6)}`,
        birthDate: '2000-01-15',
        address: 'Rua de Teste, 40',
        email,
        password,
      })
      .expect(201);

    return { email, password };
  }

  it('returns a token and public user data with valid credentials', async () => {
    const { email, password } = await createLoginUser();

    const response = await request(app)
      .post('/api/sessions')
      .send({ email, password })
      .expect(200);

    expect(response.body.data).toEqual(
      expect.objectContaining({
        token: expect.any(String),
        user: expect.objectContaining({ email }),
      }),
    );
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('rejects invalid credentials', async () => {
    const { email } = await createLoginUser();

    await request(app)
      .post('/api/sessions')
      .send({ email, password: 'SenhaErrada123' })
      .expect(401);
  });
});

describe('collection and checkout contracts', () => {
  it('returns collection entries using gameId without exposing the internal game snapshot', async () => {
    await request(app)
      .post('/api/cart')
      .send({
        game: {
          id: 'test-game-collection',
          title: 'Game for collection',
          priceInCents: 1200,
          price: {
            currency: 'BRL',
          },
        },
      })
      .expect(201);

    const response = await request(app)
      .get('/api/cart')
      .expect(200);

    const entry = response.body.data.find(
      (item) => item.gameId === 'test-game-collection',
    );

    expect(entry).toEqual(
      expect.objectContaining({
        gameId: 'test-game-collection',
        addedAt: expect.any(String),
      }),
    );
    expect(entry).not.toHaveProperty('game');
    expect(entry).not.toHaveProperty('gameSnapshot');
  });

  it('creates an order using the frontend request contract and grants the games to the library', async () => {
    const email = `checkout-${Date.now()}@example.com`;

    await request(app)
      .post('/api/users')
      .send({
        fullName: 'Checkout Test',
        nickname: `checkout${String(Date.now()).slice(-6)}`,
        birthDate: '2000-01-15',
        address: 'Rua de Teste, 10',
        email,
        password: 'CanGames123',
      })
      .expect(201);

    const login = await request(app)
      .post('/api/sessions')
      .send({
        email,
        password: 'CanGames123',
      })
      .expect(200);

    const token = login.body.data.token;
    const auth = { Authorization: `Bearer ${token}` };

    const game = {
      id: 'test-game-order',
      title: 'Game for order',
      priceInCents: 2599,
      price: {
        currency: 'BRL',
      },
    };

    await request(app)
      .post('/api/cart')
      .set(auth)
      .send({ game })
      .expect(201);

    const checkout = await request(app)
      .post('/api/orders')
      .set(auth)
      .send({
        gameIds: [game.id],
        paymentMethod: 'pix',
      })
      .expect(201);

    expect(checkout.body.data).toEqual(
      expect.objectContaining({
        id: expect.stringMatching(/^CAN-[A-F0-9]{6}$/),
        gameIds: [game.id],
        paymentMethod: 'pix',
        total: 25.99,
        currency: 'BRL',
        createdAt: expect.any(String),
      }),
    );

    const library = await request(app)
      .get('/api/library')
      .set(auth)
      .expect(200);

    expect(library.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          gameId: game.id,
          addedAt: expect.any(String),
        }),
      ]),
    );

    const cart = await request(app)
      .get('/api/cart')
      .set(auth)
      .expect(200);

    expect(cart.body.data).toHaveLength(0);
  });

  it('accepts BRL and USD games and separates checkout totals by currency', async () => {
    const email = `currencies-${Date.now()}@example.com`;

    await request(app)
      .post('/api/users')
      .send({
        fullName: 'Currency Checkout Test',
        nickname: `currency${String(Date.now()).slice(-6)}`,
        birthDate: '2000-01-15',
        address: 'Rua de Teste, 20',
        email,
        password: 'CanGames123',
      })
      .expect(201);

    const login = await request(app)
      .post('/api/sessions')
      .send({
        email,
        password: 'CanGames123',
      })
      .expect(200);

    const token = login.body.data.token;
    const auth = { Authorization: `Bearer ${token}` };

    await request(app)
      .post('/api/cart')
      .set(auth)
      .send({
        game: {
          id: 'test-brl-game',
          title: 'BRL Game',
          priceInCents: 2599,
          price: {
            currency: 'BRL',
          },
        },
      })
      .expect(201);

    await request(app)
      .post('/api/cart')
      .set(auth)
      .send({
        game: {
          id: 'test-usd-game',
          title: 'USD Game',
          priceInCents: 1999,
          price: {
            currency: 'USD',
          },
        },
      })
      .expect(201);

    const checkout = await request(app)
      .post('/api/orders')
      .set(auth)
      .send({
        gameIds: ['test-brl-game', 'test-usd-game'],
        paymentMethod: 'pix',
      })
      .expect(201);

    expect(checkout.body.data.currency).toBeNull();
    expect(checkout.body.data.total).toBeNull();
    expect(checkout.body.data.totalsByCurrency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          currency: 'BRL',
          totalInCents: 2599,
          total: 25.99,
        }),
        expect.objectContaining({
          currency: 'USD',
          totalInCents: 1999,
          total: 19.99,
        }),
      ]),
    );
  });
});

describe('DELETE /api/sessions', () => {
  it('requires a token', async () => {
    await request(app).delete('/api/sessions').expect(401);
  });

  it('ends the authenticated session', async () => {
    const suffix = Date.now();
    const email = `logout-${suffix}@example.com`;
    const password = 'CanGames123';

    await request(app)
      .post('/api/users')
      .send({
        fullName: 'Logout Test',
        nickname: `logout${String(suffix).slice(-6)}`,
        birthDate: '2000-01-15',
        address: 'Rua de Teste, 30',
        email,
        password,
      })
      .expect(201);

    const login = await request(app)
      .post('/api/sessions')
      .send({ email, password })
      .expect(200);

    const auth = { Authorization: `Bearer ${login.body.data.token}` };

    await request(app).delete('/api/sessions').set(auth).expect(204);

    await request(app).get('/api/users/me').set(auth).expect(401);
  });
});
