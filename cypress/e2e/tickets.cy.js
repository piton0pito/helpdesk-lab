import { TicketsPage } from '../pages/TicketsPage';
import { TicketForm } from '../pages/TicketForm';

const page = new TicketsPage();
const form = new TicketForm();

describe('HelpDesk — E2E-проверки', () => {
  beforeEach(() => {
    cy.request('POST', '/api/__reset');
  });

  it('показывает исходные заявки', () => {
    page.open();
    cy.get('[data-testid="page-title"]').should('contain', 'HelpDesk');
    page.items().should('have.length', 4);
    page.count().should('have.text', '4');
  });

  it('создаёт заявку через форму и показывает её в списке', () => {
    page.open();
    form.fill({
      title: 'Сбой принтера',
      description: 'Принтер в аудитории не отвечает',
      category: 'hardware',
      priority: 'high'
    });
    form.submit();

    form.message().should('contain', 'создана');
    page.items().should('have.length', 5);
    page.itemByTitle('Сбой принтера').should('contain', 'Новая');
    page.itemByTitle('Сбой принтера').should('contain', 'Высокий');
  });

  it('ищет и фильтрует совместно: search + status + category', () => {
    page.open();
    page.searchFor('vpn');
    page.setStatus('new');
    page.setCategory('network');

    page.items().should('have.length', 1);
    page.itemByTitle('VPN недоступен').should('exist');
    page.count().should('have.text', '1');
  });

  it('фильтрует по приоритету', () => {
    page.open();
    page.setPriority('high');

    page.items().should('have.length', 2);
    page.count().should('have.text', '2');
  });

  it('переводит заявку в работу и завершает через интерфейс', () => {
    page.open();

    page.itemByTitle('VPN недоступен').within(() => {
      cy.contains('button', 'В работу').click();
    });
    page.itemByTitle('VPN недоступен').should('contain', 'В работе');

    page.itemByTitle('VPN недоступен').within(() => {
      cy.contains('button', 'Завершить').click();
    });
    page.itemByTitle('VPN недоступен').should('contain', 'Завершена');
  });

  it('безопасно отображает HTML-разметку из пользовательского текста', () => {
    page.open();
    form.fill({
      title: '<b>Важно</b>',
      description: '<img src=x onerror=alert(1)> описание',
      category: 'software',
      priority: 'low'
    });
    form.submit();

    form.message().should('contain', 'создана');
    page.items().should('have.length', 5);

    // Текст сохранён как есть, но разметка НЕ интерпретируется.
    cy.get('[data-testid="ticket-list"]').should('contain.text', '<b>Важно</b>');
    cy.get('[data-testid="ticket-list"] b').should('not.exist');
    cy.get('[data-testid="ticket-list"] img').should('not.exist');
  });
});