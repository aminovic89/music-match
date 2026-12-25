// Aucune base réelle : on ne teste que les compteurs.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
jest.mock('../database/db', () => ({ query: jest.fn().mockResolvedValue({ rows: [] }) }));

const request = require('supertest');
const app = require('../app');

beforeAll(() => { process.env.TEST_RATE_LIMIT = 'true'; });
afterAll(() => { delete process.env.TEST_RATE_LIMIT; });

const login = (email, ip) =>
  request(app).post('/api/auth/login').set('cf-connecting-ip', ip).send({ email, password: 'x' });

it('bloque après 10 échecs, sans bloquer un autre email ni une autre adresse IP', async () => {
  for (let i = 0; i < 10; i++) expect((await login('a@test.fr', '1.1.1.1')).status).toBe(401);
  const res = await login('A@test.fr', '1.1.1.1');
  expect(res.status).toBe(429);
  expect(res.body.error).toMatch(/Trop de tentatives/);
  expect((await login('b@test.fr', '1.1.1.1')).status).toBe(401);
  expect((await login('a@test.fr', '2.2.2.2')).status).toBe(401);
});

it('limite les demandes de réinitialisation par email, quelle que soit l\'IP', async () => {
  const forgot = (ip) =>
    request(app).post('/api/auth/forgot-password').set('cf-connecting-ip', ip).send({ email: 'c@test.fr' });
  for (let i = 0; i < 3; i++) expect((await forgot(`3.3.3.${i}`)).status).toBe(200);
  expect((await forgot('3.3.3.9')).status).toBe(429);
});
