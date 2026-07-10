import puppeteer, { type Page } from 'puppeteer';
import type { CustomerSource, ScrapedCustomer } from '../../domain/ports';
import type { Logger } from '../../lib/logger';

export interface RouteStarConfig {
  baseUrl: string;
  username: string;
  password: string;
  headless: boolean;
}

const LAUNCH_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--disable-features=IsolateOrigins,site-per-process',
];

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

type ProgressFn = (percent: number, message: string) => void;

export class RouteStarScraper implements CustomerSource {
  constructor(
    private readonly cfg: RouteStarConfig,
    private readonly logger: Logger,
  ) {}

  get configured(): boolean {
    return Boolean(this.cfg.username && this.cfg.password);
  }

  async fetchCustomers(
    onPage: (customers: ScrapedCustomer[], pageNumber: number) => Promise<void>,
    onProgress?: ProgressFn,
  ): Promise<number> {
    if (!this.configured) {
      throw new Error('ROUTESTAR_USERNAME / ROUTESTAR_PASSWORD are not set');
    }
    onProgress?.(5, 'Launching browser…');
    const browser = await puppeteer.launch({ headless: this.cfg.headless, args: LAUNCH_ARGS });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });
      page.setDefaultTimeout(30000);
      page.setDefaultNavigationTimeout(30000);

      onProgress?.(10, 'Logging into RouteStar…');
      await this.login(page);

      onProgress?.(30, 'Loading customers page…');
      await this.navigateToCustomers(page);

      const total = await this.scrapeAll(page, onPage, onProgress);
      this.logger.info({ total }, 'routestar scrape complete');
      return total;
    } finally {
      await browser.close();
    }
  }

  private async login(page: Page): Promise<void> {
    const { baseUrl, username, password } = this.cfg;
    await page.goto(`${baseUrl}/web/login/`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForSelector('input[name="username"], #username', { timeout: 10000 });

    const usernameInput = await page.$('input[name="username"], #username');
    if (!usernameInput) throw new Error('RouteStar login: username field not found');
    await usernameInput.click({ clickCount: 3 });
    await usernameInput.type(username);

    const passwordInput = await page.$('input[name="password"], #password');
    if (!passwordInput) throw new Error('RouteStar login: password field not found');
    await passwordInput.click({ clickCount: 3 });
    await passwordInput.type(password);

    await page.click('button[type="submit"], input[type="submit"], #login-btn, .login-btn');

    try {
      await Promise.race([
        page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }),
        page.waitForSelector('.dashboard, #dashboard, .main-content, nav, .sidebar', {
          timeout: 30000,
        }),
      ]);
    } catch {
    }

    if (page.url().includes('/login')) {
      const errorMsg = await page
        .$eval('.error, .alert-danger, .login-error', (el) => el.textContent)
        .catch(() => null);
      throw new Error(`RouteStar login failed: ${errorMsg ?? 'still on login page'}`);
    }
    this.logger.info('routestar login successful');
  }

  private async navigateToCustomers(page: Page): Promise<void> {
    await page.goto(`${this.cfg.baseUrl}/web/customers/`, {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });
    await page.waitForSelector('#customer-list-table, .handsontable, table', { timeout: 30000 });

    const hasSelect = await page.$('#items_per_page');
    if (hasSelect) {
      await page.select('#items_per_page', '20').catch(() => []);
      await sleep(2000);
      await page.waitForNetworkIdle({ timeout: 10000 }).catch(() => undefined);
    }
  }

  private async scrapeCurrentPage(page: Page): Promise<ScrapedCustomer[]> {
    await sleep(1000);
    return page.evaluate((baseUrl: string): ScrapedCustomer[] => {
      const results: ScrapedCustomer[] = [];
      const table =
        document.querySelector('#customer-list-table .ht_master tbody') ||
        document.querySelector('.handsontable tbody') ||
        document.querySelector('#customer-list-table tbody') ||
        document.querySelector('table tbody');
      if (!table) return results;

      const rows = table.querySelectorAll('tr');
      rows.forEach((row, index) => {
        const cells = row.querySelectorAll('td');
        if (cells.length < 5) return;

        const t = Array.from(cells).map((c) => (c.textContent || '').trim());

        const nameLink = cells[0]?.querySelector('a');
        const name = (nameLink?.textContent || t[0] || '').trim();
        const detailUrl = nameLink?.getAttribute('href') || '';
        if (!name || name.toLowerCase() === 'name' || name.toLowerCase() === 'customer') return;

        const idMatch = detailUrl.match(/customerdetail\/([^/]+)/);
        const routeStarId = idMatch ? idMatch[1] : `row-${index}`;

        const activeCheckbox = cells[8]?.querySelector(
          'input[type="checkbox"]',
        ) as HTMLInputElement | null;
        const paperlessCheckbox = cells[9]?.querySelector(
          'input[type="checkbox"]',
        ) as HTMLInputElement | null;

        results.push({
          routeStarId,
          name,
          address: t[1],
          city: t[2],
          state: t[3],
          zipCode: t[4],
          phone: (cells[5]?.querySelector('a')?.textContent || t[5] || '').trim(),
          email: (cells[6]?.querySelector('a')?.textContent || t[6] || '').trim(),
          company: t[7],
          isActive: activeCheckbox ? activeCheckbox.checked : true,
          isPaperless: paperlessCheckbox ? paperlessCheckbox.checked : false,
          grouping: t[10],
          onRoute: t[11],
          createdInRouteStar: t[12],
          account: t[13],
          salesRep: t[14],
          customerType: t[15],
          balance: parseFloat((t[16] || '0').replace(/[^0-9.-]/g, '')) || 0,
          detailUrl: detailUrl ? `${baseUrl}${detailUrl}` : '',
        });
      });
      return results;
    }, this.cfg.baseUrl);
  }

  private async scrapeAll(
    page: Page,
    onPage: (customers: ScrapedCustomer[], pageNumber: number) => Promise<void>,
    onProgress?: ProgressFn,
  ): Promise<number> {
    let total = 0;
    let currentPage = 1;
    let consecutiveEmpty = 0;

    onProgress?.(50, 'Scraping page 1…');
    const firstPage = await this.scrapeCurrentPage(page);
    if (firstPage.length > 0) {
      await onPage(firstPage, 1);
      total += firstPage.length;
    }

    while (consecutiveEmpty < 2) {
      currentPage++;

      let navigated = await page.evaluate(
        (targetPage: number): { success: boolean; activePage?: number } => {
          const links = document.querySelectorAll('.pagination li[data-lp] a');
          for (const link of Array.from(links)) {
            const li = link.parentElement;
            const num = li ? parseInt(li.getAttribute('data-lp') || '', 10) : Number.NaN;
            if (num === targetPage) {
              (link as HTMLElement).click();
              return { success: true };
            }
          }
          return { success: false };
        },
        currentPage,
      );

      if (!navigated.success) {
        const clickedNext = await page.evaluate((): boolean => {
          const nextLi = document.querySelector('.pagination li.next:not(.disabled)');
          const link = nextLi?.querySelector('a');
          if (link) {
            (link as HTMLElement).click();
            return true;
          }
          return false;
        });
        if (!clickedNext) break;
        await sleep(1000);

        navigated = await page.evaluate(
          (targetPage: number): { success: boolean; activePage?: number } => {
            const links = document.querySelectorAll('.pagination li[data-lp] a');
            for (const link of Array.from(links)) {
              const li = link.parentElement;
              const num = li ? parseInt(li.getAttribute('data-lp') || '', 10) : Number.NaN;
              if (num === targetPage) {
                (link as HTMLElement).click();
                return { success: true };
              }
            }
            const activeLi = document.querySelector('.pagination li.active');
            const activeNum = activeLi
              ? parseInt(activeLi.getAttribute('data-lp') || '', 10)
              : Number.NaN;
            return { success: false, activePage: Number.isNaN(activeNum) ? undefined : activeNum };
          },
          currentPage,
        );

        if (!navigated.success) {
          if (navigated.activePage && navigated.activePage >= currentPage) {
            currentPage = navigated.activePage;
          } else {
            break;
          }
        }
      }

      await sleep(1500);
      onProgress?.(Math.min(50 + currentPage * 2, 90), `Scraping page ${currentPage}…`);
      const pageCustomers = await this.scrapeCurrentPage(page);

      if (pageCustomers.length === 0) {
        consecutiveEmpty++;
      } else {
        consecutiveEmpty = 0;
        await onPage(pageCustomers, currentPage);
        total += pageCustomers.length;
      }

      if (currentPage > 50) break;
    }

    return total;
  }
}
