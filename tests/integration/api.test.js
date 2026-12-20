'use strict';
const { createApp } = require('../../src/app');

let server;
let base;

async function boot(seed = []) {
  server = createApp({ seed });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}

async function shutdown() {
  await new Promise((resolve) => server.close(resolve));
}

async function postTicket(over = {}) {
  const response = await fetch(`${base}/api/tickets`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Сбой принтера',
      description: 'Принтер в аудитории не отвечает',
      category: 'hardware',
      priority: 'medium',
      ...over
    })
  });
  return { response, body: await response.json() };
}

const seed = () => [
  { id: 1, title: 'VPN недоступен', description: 'Не удается подключиться к учебной сети', category: 'network', priority: 'high', status: 'new', createdAt: '2026-10-01T09:00:00.000Z' },
  { id: 2, title: 'Ошибка в офисном пакете', description: 'При сохранении файла появляется ошибка', category: 'software', priority: 'medium', status: 'in_progress', createdAt: '2026-10-02T12:00:00.000Z' },
  { id: 3, title: 'Мышь не работает', description: 'Не реагирует кнопка мыши в кабинете', category: 'hardware', priority: 'low', status: 'new', createdAt: '2026-10-03T11:00:00.000Z' },
  { id: 4, title: 'Wi-Fi на этаже', description: 'Нет доступа к сети на третьем этаже', category: 'network', priority: 'high', status: 'resolved', createdAt: '2026-10-04T15:00:00.000Z' }
];

beforeEach(async () => { await boot([]); });
afterEach(async () => { await shutdown(); });

test('GET /api/health отвечает HTTP 200', async () => {
  const response = await fetch(`${base}/api/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('POST /api/tickets создаёт корректную заявку', async () => {
  const { response, body } = await postTicket();
  expect(response.status).toBe(201);
  expect(body.ticket.id).toBe(1);
  expect(body.ticket.status).toBe('new');
});

test('POST + GET: заявка сохраняется и возвращается с нормализованной темой', async () => {
  const { body } = await postTicket({ title: '  Сбой   принтера  ' });
  expect(body.ticket.title).toBe('Сбой принтера');

  const get = await fetch(`${base}/api/tickets`);
  const data = await get.json();
  expect(data.total).toBe(1);
  expect(data.items[0].title).toBe('Сбой принтера');
  expect(data.items[0].id).toBe(body.ticket.id);
});

test('HTTP 400 при невалидных данных не меняет количество заявок', async () => {
  const { response, body } = await postTicket({
    title: 'abc',
    description: 'short',
    category: 'unknown',
    priority: 'bad'
  });
  expect(response.status).toBe(400);
  expect(body.errors).toHaveProperty('title');
  expect(body.errors).toHaveProperty('description');
  expect(body.errors).toHaveProperty('category');
  expect(body.errors).toHaveProperty('priority');

  const get = await fetch(`${base}/api/tickets`);
  const data = await get.json();
  expect(data.total).toBe(0);
});

test('search + status + category работают совместно (AND, без учёта регистра)', async () => {
  await shutdown();
  await boot(seed());

  const response = await fetch(
    `${base}/api/tickets?search=vpn&status=new&category=network`
  );
  const data = await response.json();
  expect(response.status).toBe(200);
  expect(data.total).toBe(1);
  expect(data.items[0].id).toBe(1);
});

test('PATCH: 400 — неизвестный статус, 404 — отсутствующий ID, 409 — запрещённый переход', async () => {
  await postTicket();

  // new -> resolved запрещён (пропуск этапа) → 409
  let response = await fetch(`${base}/api/tickets/1/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'resolved' })
  });
  expect(response.status).toBe(409);

  // new -> in_progress разрешён → 200
  response = await fetch(`${base}/api/tickets/1/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'in_progress' })
  });
  expect(response.status).toBe(200);
  expect((await response.json()).ticket.status).toBe('in_progress');

  // in_progress -> new запрещён → 409
  response = await fetch(`${base}/api/tickets/1/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'new' })
  });
  expect(response.status).toBe(409);

  // in_progress -> resolved разрешён → 200
  response = await fetch(`${base}/api/tickets/1/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'resolved' })
  });
  expect(response.status).toBe(200);

  // Неизвестный статус → 400
  response = await fetch(`${base}/api/tickets/1/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'bad' })
  });
  expect(response.status).toBe(400);

  // Отсутствующий ID → 404
  response = await fetch(`${base}/api/tickets/999/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'in_progress' })
  });
  expect(response.status).toBe(404);
});

test('Порядок заявок: high → medium → low; внутри приоритета новые выше', async () => {
  await shutdown();
  await boot(seed());

  const response = await fetch(`${base}/api/tickets`);
  const data = await response.json();
  // Среди high: id=4 (создана 04.10) выше id=1 (создана 01.10)
  expect(data.items.map((t) => t.id)).toEqual([4, 1, 2, 3]);
});

test('TDD: GET /api/tickets?priority=high фильтрует по приоритету', async () => {
  await shutdown();
  await boot(seed());

  const response = await fetch(`${base}/api/tickets?priority=high`);
  const data = await response.json();
  expect(response.status).toBe(200);
  expect(data.total).toBe(2);
  expect(data.items.map((t) => t.id).sort()).toEqual([1, 4]);
});

test('Тело запроса не JSON → 400', async () => {
  const response = await fetch(`${base}/api/tickets`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: 'not-json'
  });
  expect(response.status).toBe(400);
});