'use strict';
const {
  normalizeTitle,
  validateTicketInput,
  canChangeStatus,
  filterAndSort
} = require('../../src/core');

const validInput = (over = {}) => ({
  title: 'Ошибка печати',
  description: 'Принтер не печатает документ',
  category: 'hardware',
  priority: 'low',
  ...over
});

describe('core: unit-тесты', () => {
  test('удаляет пробелы в начале и конце темы', () => {
    expect(normalizeTitle('  Ошибка принтера  ')).toBe('Ошибка принтера');
  });

  test('сворачивает внутренние пробельные последовательности в один пробел', () => {
    expect(normalizeTitle('  Сбой   принтера\tв  аудитории  '))
      .toBe('Сбой принтера в аудитории');
  });

  test('возвращает пустую строку для нестрокового входа', () => {
    expect(normalizeTitle(null)).toBe('');
    expect(normalizeTitle(undefined)).toBe('');
    expect(normalizeTitle(123)).toBe('');
  });

  test.each([
    ['abcd', true],
    ['abcde', false],
    ['  abcde  ', false],
    ['a'.repeat(80), false],
    ['a'.repeat(81), true],
    ['  ' + 'a'.repeat(80) + '  ', false],
    ['  ' + 'a'.repeat(81) + '  ', true]
  ])('границы темы (вход: %s) → ошибка=%s', (title, hasError) => {
    const errors = validateTicketInput(validInput({ title }));
    if (hasError) expect(errors).toHaveProperty('title');
    else expect(errors).not.toHaveProperty('title');
  });

  test.each([
    ['123456789', true],
    ['1234567890', false],
    ['a'.repeat(500), false],
    ['a'.repeat(501), true],
    ['  1234567890  ', false]
  ])('границы описания (вход: %s) → ошибка=%s', (description, hasError) => {
    const errors = validateTicketInput(validInput({ description }));
    if (hasError) expect(errors).toHaveProperty('description');
    else expect(errors).not.toHaveProperty('description');
  });

  test('отклоняет неизвестную категорию', () => {
    const errors = validateTicketInput(validInput({ category: 'unknown' }));
    expect(errors).toHaveProperty('category');
  });

  test('отклоняет неизвестный приоритет', () => {
    const errors = validateTicketInput(validInput({ priority: 'critical' }));
    expect(errors).toHaveProperty('priority');
  });

  test('нестроковый/невалидный объект входа', () => {
    expect(validateTicketInput(null)).toHaveProperty('input');
    expect(validateTicketInput([])).toHaveProperty('input');
    expect(validateTicketInput('x')).toHaveProperty('input');
  });

  test.each([
    ['new', 'in_progress', true],
    ['new', 'resolved', false],
    ['in_progress', 'resolved', true],
    ['in_progress', 'new', false],
    ['resolved', 'new', false],
    ['resolved', 'in_progress', false],
    ['resolved', 'resolved', false],
    ['new', 'new', false],
    ['new', 'bad', false],
    ['bad', 'new', false]
  ])('переход %s -> %s ожидается %s', (from, to, expected) => {
    expect(canChangeStatus(from, to)).toBe(expected);
  });

  test('сортирует: high, medium, low; внутри приоритета — более новые выше', () => {
    const tickets = [
      { id: 1, title: 'A', description: 'd', category: 'hardware', priority: 'high', status: 'new', createdAt: '2026-10-01T00:00:00.000Z' },
      { id: 2, title: 'B', description: 'd', category: 'hardware', priority: 'high', status: 'new', createdAt: '2026-10-05T00:00:00.000Z' },
      { id: 3, title: 'C', description: 'd', category: 'hardware', priority: 'medium', status: 'new', createdAt: '2026-10-09T00:00:00.000Z' },
      { id: 4, title: 'D', description: 'd', category: 'hardware', priority: 'low', status: 'new', createdAt: '2026-10-10T00:00:00.000Z' }
    ];
    expect(filterAndSort(tickets).map((t) => t.id)).toEqual([2, 1, 3, 4]);
  });

  test('поиск без учёта регистра и с обрезкой строки', () => {
    const tickets = [{
      id: 1, title: 'VPN недоступен',
      description: 'Не удается подключиться к учебной сети',
      category: 'network', priority: 'high', status: 'new',
      createdAt: '2026-10-01T09:00:00.000Z'
    }];
    expect(filterAndSort(tickets, { search: '  vpn  ' })).toHaveLength(1);
    expect(filterAndSort(tickets, { search: 'УЧЕБНОЙ' })).toHaveLength(1);
  });

  test('AND-фильтры: search + status + category', () => {
    const tickets = [
      { id: 1, title: 'VPN недоступен', description: 'Не удается подключиться к учебной сети', category: 'network', priority: 'high', status: 'new', createdAt: '2026-10-01T09:00:00.000Z' },
      { id: 2, title: 'VPN в филиале', description: 'Другое описание для сети', category: 'network', priority: 'low', status: 'resolved', createdAt: '2026-10-02T09:00:00.000Z' },
      { id: 3, title: 'Мышь не работает', description: 'Не реагирует кнопка мыши', category: 'hardware', priority: 'low', status: 'new', createdAt: '2026-10-03T09:00:00.000Z' }
    ];
    const result = filterAndSort(tickets, { search: 'vpn', status: 'new', category: 'network' });
    expect(result.map((t) => t.id)).toEqual([1]);
  });

  test('фильтр priority (TDD-задание)', () => {
    const tickets = [
      { id: 1, title: 'A', description: 'd', category: 'hardware', priority: 'high', status: 'new', createdAt: '2026-10-01T00:00:00.000Z' },
      { id: 2, title: 'B', description: 'd', category: 'hardware', priority: 'low', status: 'new', createdAt: '2026-10-02T00:00:00.000Z' }
    ];
    expect(filterAndSort(tickets, { priority: 'high' }).map((t) => t.id)).toEqual([1]);
  });
});