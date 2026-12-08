# Доступ к 1С:ИТС и 1С:Фреш через Playwright

Этот локальный помощник открывает документацию ERP 2.6 на 1С:ИТС и учебный
портал 1С:Фреш в отдельных браузерных контекстах. Для каждого сайта используется
своя сессия; логин и пароль вводятся вручную на странице входа и не попадают в
код, терминальную историю или репозиторий. При входе на 1С:ИТС помощник открывает
форму по ссылке «Вход», запускает «Войти через Портал 1С:ИТС» и после авторизации
возвращает браузер к глоссарию. Для 1С:Фреш открывается собственная форма
авторизации.

## Установка

На этом Mac должен быть установлен Google Chrome. Из корня репозитория выполните
один раз:

```sh
npm --prefix scripts/edm-browser install
```

Playwright запускает установленный Chrome: загрузка отдельного Chromium здесь не
подходит, потому что на этой машине macOS 13.

## Первый вход или повторная авторизация

Выполните нужную команду и войдите в открывшемся окне браузера:

```sh
npm --prefix scripts/edm-browser run login:its
npm --prefix scripts/edm-browser run login:fresh
```

Для входа в оба сайта подряд:

```sh
npm --prefix scripts/edm-browser run login:both
```

`login:both` обрабатывает сайты по очереди: сначала введите учётные данные
Портала 1С:ИТС, затем отдельные учётные данные 1С:Фреш.

Когда нужная страница открылась после входа, нажмите Enter в терминале. Сессии
сохраняются независимо в `~/Library/Application Support/edm-browser/auth/its.json`
и `fresh.json`. Пароли не сохраняются. Ранее сохранённые сессии в каталоге
`~/Library/Application Support/edm-playwright/auth` также открываются; повторный
вход сохраняет сессию в новом каталоге.

## Открытие сохранённых сессий

Из корня репозитория открыть сохранённые сессии обоих сайтов можно короткой командой:

```sh
npm run its:open:both
```

Она вызывает `open:both` из пакета `scripts/edm-browser`. Отдельные сессии и прямые команды:

```sh
npm --prefix scripts/edm-browser run open:its
npm --prefix scripts/edm-browser run open:fresh
npm --prefix scripts/edm-browser run open:both
```

Если сайт завершил сессию, повторите соответствующую команду `login:*`. После
начала работы в окне нажмите Enter в терминале, чтобы закрыть браузер.

## Где найти документацию 1С:ERP 2.6

В ИТС к документации ведёт раздел:

**Главная → Инструкции по учету в программах 1С → Документация для пользователей 1С → 1С:ERP Управление предприятием 2, редакция 2.6.**

Прямая ссылка на ERP 2.6:
<https://its.1c.ru/db/erp26doc>

Внутри откройте нужную главу в дереве слева, затем выберите подраздел. Дерево
сгруппировано по областям ERP: НСИ, планирование, продажи, закупки, склад,
производство, финансы, активы и другие разделы. Поиск по сайту находится в
верхней части страницы. Саму статью читайте в центральной области. Для
сопутствующих пособий см. главу **23. Полезные методические материалы**.

## Где найти определения

В дереве ERP 2.6 выберите главу **22. Глоссарий** или откройте её напрямую:

<https://its.1c.ru/db/erp26doc#bookmark:Glossary:Glossary>

Глоссарий представлен таблицей с колонками **Термин** и **Определение**. На
проверенной странице он содержал 655 терминов; количество может меняться.

### Как прочитать одно определение через Playwright

Таблица загружается во вложенный iframe **«Документ»** с id
`w_metadata_doc_frame`. Поэтому `page.locator('table tr')` ищет таблицу не в том
контексте; используйте `page.frameLocator(...)`. Ниже пример поиска одного
термина по точному названию. Чтобы запускать его отдельно, сохраните пример как
`scripts/edm-browser/lookup-term.mjs` и из корня репозитория выполните:

```sh
node scripts/edm-browser/lookup-term.mjs
```

Код:

```js
import { homedir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const authFile = path.join(
  homedir(),
  'Library',
  'Application Support',
  'edm-browser',
  'auth',
  'its.json',
);
const url = 'https://its.1c.ru/db/erp26doc#bookmark:Glossary:Glossary';
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  const context = await browser.newContext({ storageState: authFile });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  const rows = page.frameLocator('#w_metadata_doc_frame').locator('table tr');
  await rows.first().waitFor();

  const term = 'Авансовый отчет';
  const cells = await rows.evaluateAll((items, searchTerm) => {
    const row = items.find((item) => item.cells[0]?.innerText.trim() === searchTerm);
    return row ? [...row.cells].map((cell) => cell.innerText.trim()) : null;
  }, term);

  if (!cells) throw new Error(`Термин не найден: ${term}`);
  console.log(`${cells[0]} — ${cells[1]}`);
  await context.close();
} finally {
  await browser.close();
}
```

Первая строка таблицы содержит заголовки; последующие строки — пары термина и
определения. Для другого понятия замените значение `term`. Если форма страницы
изменится, проверьте id iframe и структуру таблицы в инспекторе браузера.

Файлы состояния содержат cookies и данные авторизации, поэтому хранятся вне
репозитория с ограниченными правами доступа. Не копируйте их и не отправляйте.
