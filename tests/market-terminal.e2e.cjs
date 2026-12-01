const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'https://technofront.org';
const ROUTES = ['/us/', '/', '/fr/', '/es/', '/de/', '/ar/'];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    for (const route of ROUTES) {
      const page = await browser.newPage();
      await page.addInitScript(() => {
        localStorage.removeItem('stockpilot-terminal-watchlist-v1');
        localStorage.removeItem('stockpilot-terminal-practice-v1');
      });
      // Keep third-party TradingView embeds deterministic in CI; verify TechnoFront mounts them.
      await page.route('https://s3.tradingview.com/external-embedding/embed-widget-screener.js', route => route.abort());
      // Exercise the real quote provider once in the primary English terminal.
      // Other locale passes verify the UI's graceful unavailable state without
      // sending repeated identical quote requests that can trigger provider throttling.
      if (route !== '/us/') {
        await page.route('https://stockpilot-lookup.midochamass6699.workers.dev/**', async requestRoute => {
          const url = new URL(requestRoute.request().url());
          if (url.searchParams.get('action') === 'quote') {
            await requestRoute.abort();
          } else if (url.searchParams.get('action') === 'search' && url.searchParams.get('q') === 'Acme Demo') {
            await requestRoute.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: [{ symbol: 'ACME', name: 'Acme Demo', exchange: 'NASDAQ', country: 'United States' }] })
            });
          } else {
            await requestRoute.continue();
          }
        });
      }
      try {
        const response = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
        if (!response || !response.ok()) throw new Error('Page HTTP status: ' + (response && response.status()));
        await page.waitForFunction(() => typeof window.StockPilotResolveSymbol === 'function', { timeout: 20000 });

        const apple = await page.evaluate(() => window.StockPilotResolveSymbol('Apple', 'NASDAQ'));
        if (apple !== 'NASDAQ:AAPL') throw new Error('Apple resolved to ' + apple);

        const terminal = page.locator('#market-terminal');
        await terminal.waitFor({ state: 'visible', timeout: 15000 });
        const topExpand = page.locator('#sp-terminal-toggle-top');
        const bottomExpand = page.locator('#sp-terminal-toggle');
        const workspace = page.locator('#sp-terminal-workspace');
        await topExpand.waitFor({ state: 'visible', timeout: 10000 });
        await topExpand.click();
        await workspace.waitFor({ state: 'hidden', timeout: 5000 });
        await topExpand.click();
        await workspace.waitFor({ state: 'visible', timeout: 5000 });
        await bottomExpand.click();
        await workspace.waitFor({ state: 'hidden', timeout: 5000 });
        await bottomExpand.click();
        await workspace.waitFor({ state: 'visible', timeout: 5000 });

        const symbol = page.locator('#sp-terminal-symbol');
        await symbol.fill('Apple');
        await page.locator('#sp-terminal-load').click();
        await page.locator('#sp-terminal-chart iframe').first().waitFor({ state: 'attached', timeout: 30000 });

        const tabs = page.locator('#market-terminal [data-sp-tool]');
        const expectedTabs = route === '/ar/' ? 5 : 7;
        if (await tabs.count() !== expectedTabs) {
          throw new Error('Expected ' + expectedTabs + ' terminal tabs on ' + route + '; found ' + await tabs.count());
        }
        for (let i = 0; i < expectedTabs; i++) {
          await tabs.nth(i).click();
          const panel = page.locator('#sp-terminal-tool-panel-' + i);
          await panel.waitFor({ state: 'visible', timeout: 5000 });
          if (!(await panel.evaluate(el => el.classList.contains('is-active')))) {
            throw new Error('Terminal tab ' + i + ' did not activate its panel');
          }
        }

        // ETF Explorer and calculator are available on the seven-tab editions.
        if (expectedTabs === 7) {
          await page.locator('#market-terminal [data-sp-tool="5"]').click();
          await page.locator('#sp-terminal-tool-panel-5 tv-heatmap').waitFor({ state: 'attached', timeout: 10000 });
          await page.locator('#market-terminal [data-sp-tool="6"]').click();
          await page.waitForFunction(() => {
            const growth = document.querySelector('#sp-terminal-calc-growth-result')?.textContent || '';
            const yieldValue = document.querySelector('#sp-terminal-calc-yield-result')?.textContent || '';
            return growth.trim() !== '' && growth.trim() !== '—' && yieldValue === '3.00%';
          }, null, { timeout: 10000 });
        }
        await page.locator('#market-terminal [data-sp-tool="0"]').click();
        await page.locator('#sp-terminal-watch-input').fill('Apple');
        await page.locator('#sp-terminal-watch-add').click();
        await page.locator('#sp-terminal-watch-list').getByText('AAPL', { exact: true }).waitFor({ timeout: 10000 });

        await page.locator('#market-terminal [data-sp-tool="1"]').click();
        if (route !== '/ar/') {
          const liveScreener = page.locator('#sp-terminal-live-screener');
          await liveScreener.waitFor({ state: 'visible', timeout: 10000 });
          // Verify TechnoFront invoked its screener mount. The third-party script
          // is intentionally blocked above so CI does not depend on TradingView uptime.
          await page.waitForFunction(() => document.querySelector('#sp-terminal-live-screener')?.dataset.widgetInitialized === 'true', null, { timeout: 10000 });
          await liveScreener.locator('.tradingview-widget-container__widget').waitFor({ state: 'attached', timeout: 10000 });
        } else {
          // Arabic edition has a five-tab terminal without the full-market embed.
          await page.locator('#sp-terminal-screen-results').waitFor({ state: 'visible', timeout: 10000 });
        }
        await page.locator('#sp-terminal-screen-search').fill('');
        await page.locator('#sp-terminal-screen-results .sp-terminal-tool-card').first().waitFor({ state: 'visible', timeout: 15000 });
        await page.locator('#market-terminal [data-sp-tool="2"]').click();
        await page.locator('#sp-terminal-ta-widget iframe').first().waitFor({ state: 'attached', timeout: 30000 });

        await page.locator('#market-terminal [data-sp-tool="3"]').click();
        await page.locator('#sp-terminal-company-research iframe').first().waitFor({ state: 'attached', timeout: 30000 });
        await page.waitForFunction((requireLiveQuote) => {
          const text = document.querySelector('#sp-terminal-company-facts')?.textContent || '';
          return text.includes('LATEST PRICE') || text.includes('SNAPSHOT PRICE') || text.includes('Latest quote unavailable');
        }, route === '/us/', { timeout: 30000 });

        await page.locator('#market-terminal [data-sp-tool="4"]').click();
        await page.locator('#sp-terminal-paper-symbol').fill('Apple');
        await page.locator('#sp-terminal-paper-units').fill('1');
        await page.locator('#sp-terminal-paper-entry').fill('100');
        await page.locator('#sp-terminal-paper-add').click();
        await page.locator('#sp-terminal-paper-list').getByText('AAPL', { exact: false }).waitFor({ timeout: 10000 });
        await page.waitForFunction((requireLiveQuote) => {
          const text = document.querySelector('#sp-terminal-paper-list')?.textContent || '';
          return text.includes('AAPL') && !text.includes('Loading…');
        }, route === '/us/', { timeout: 30000 });

        // Check Any Stock must return to this same edition and load the result
        // inside its homepage Market Terminal, never /stock-explorer.html.
        const quickForm = page.locator('#tf-company-quick-form,#tf-fr-company-form,#stock-check-entry').first();
        await quickForm.waitFor({ state: 'visible', timeout: 15000 });
        await quickForm.locator('input').first().fill(route === '/us/' ? 'Broadcom Inc.' : 'Acme Demo');
        const expectedSymbol = route === '/us/' ? 'NASDAQ:AVGO' : 'NASDAQ:ACME';
        const expectedTicker = route === '/us/' ? 'AVGO' : 'ACME';
        await quickForm.locator('button[type="submit"],button').first().click();
        const resultPanel = quickForm.locator('.sp-stock-search-results');
        await resultPanel.waitFor({ state: 'visible', timeout: 10000 });
        if (await page.evaluate(() => window.innerWidth > 700)) {
          const positions = await quickForm.evaluate(form => ({
            input: form.querySelector('.sp-stock-search-inputs').getBoundingClientRect().left,
            results: form.querySelector('.sp-stock-search-results').getBoundingClientRect().left
          }));
          if (positions.results <= positions.input) throw new Error('Company listings did not appear to the right of the search box');
        }
        const matchButton = quickForm.locator('[role="status"] button').first();
        await matchButton.waitFor({ state: 'visible', timeout: 20000 });
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 25000 }),
          matchButton.click()
        ]);
        const opened = new URL(page.url());
        if (opened.pathname !== route || opened.pathname.includes('stock-explorer.html') || opened.hash !== '#market-terminal') {
          throw new Error('Check Any Stock navigated outside the homepage Market Terminal: ' + opened.href);
        }
        await page.waitForFunction((ticker) => document.querySelector('#sp-terminal-symbol')?.value === ticker, expectedTicker, { timeout: 15000 });
        await page.waitForFunction(() => {
          const terminal = document.querySelector('#market-terminal');
          return terminal && terminal.getBoundingClientRect().top < 140;
        }, null, { timeout: 10000 });
        await page.locator('#sp-terminal-chart iframe').first().waitFor({ state: 'attached', timeout: 30000 });
        const compareInput = page.locator('#sp-terminal-compare');
        await compareInput.fill('Microsoft');
        await page.locator('#sp-terminal-load').click();
        await page.waitForFunction(() => {
          const config = document.querySelector('#sp-terminal-chart script[src*="embed-widget-advanced-chart.js"]')?.textContent || '';
          return config.includes('"symbol":"NASDAQ:MSFT"');
        }, null, { timeout: 20000 });
        await page.waitForFunction(() => {
          const config = document.querySelector('#sp-terminal-chart script[src*="embed-widget-advanced-chart.js"]')?.textContent || '';
          return config.includes('"symbol":"NASDAQ:IXIC"') && config.includes('"compareSymbols"');
        }, null, { timeout: 10000 });

        // French Market Terminal comparison must resolve both company names and tickers.
        if (route === '/fr/') {
          for (const query of ['NVIDIA', 'NVDA']) {
            await compareInput.fill(query);
            await page.locator('#sp-terminal-load').click();
            await page.waitForFunction(() => {
              const config = document.querySelector('#sp-terminal-chart script[src*="embed-widget-advanced-chart.js"]')?.textContent || '';
              return config.includes('"symbol":"NASDAQ:NVDA"');
            }, null, { timeout: 20000 });
          }
        }

        console.log('PASS ' + route + ' terminal tabs, unified stock search, comparison, chart embed injection, watchlist and practice entry');
      } catch (error) {
        failures.push(route + ': ' + (error && error.stack || error));
        console.error('FAIL ' + route + ': ' + (error && error.message || error));
      } finally {
        await page.close();
      }
    }

    // Microsoft search must show only the supported NASDAQ listing, never unrelated exchange matches.
    const filterPage = await browser.newPage();
    try {
      await filterPage.route('https://stockpilot-lookup.midochamass6699.workers.dev/**', async route => {
        const url = new URL(route.request().url());
        if (url.searchParams.get('action') === 'search' && url.searchParams.get('q') === 'Microsoft') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({data:[
              {symbol:'MSFT',name:'Microsoft Corporation',exchange:'NASDAQ',country:'United States'},
              {symbol:'MSOL',name:'Microsoft Solutions',exchange:'NASDAQ',country:'United States'},
              {symbol:'MSH',name:'Microsoft Holdings',exchange:'NYSE',country:'United States'},
              {symbol:'MSFTX',name:'Microsoft Test Listing',exchange:'OTC',country:'United States'}
            ]})
          });
        } else if (url.searchParams.get('action') === 'search' && url.searchParams.get('q') === 'Shopify') {
          await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:[
            {symbol:'SHOP',name:'Shopify Inc.',exchange:'TSX',country:'Canada'},
            {symbol:'SHOP',name:'Shopify Inc.',exchange:'NASDAQ',country:'United States'},
            {symbol:'SHOP',name:'Shopify Inc.',exchange:'NYSE',country:'United States'},
            {symbol:'SHOPX',name:'Shopify Test Listing',exchange:'OTC',country:'United States'}
          ]})});
        } else {
          await route.continue();
        }
      });
      await filterPage.goto(BASE + '/us/', {waitUntil:'domcontentloaded',timeout:45000});
      const form = filterPage.locator('#tf-company-quick-form').first();
      await form.locator('input').first().fill('Microsoft');
      await form.locator('button[type="submit"],button').first().click();
      const resultPanel = form.locator('.sp-stock-search-results');
      await resultPanel.locator('.sp-stock-search-choice').first().waitFor({state:'visible',timeout:15000});
      const choices = await resultPanel.locator('.sp-stock-search-choice').allTextContents();
      if (choices.length !== 1 || !choices[0].includes('MSFT') || !choices[0].includes('NASDAQ')) {
        throw new Error('Microsoft results were not filtered to the single valid NASDAQ listing: ' + JSON.stringify(choices));
      }
      if (await resultPanel.getByText(/BEST MATCH|USE BEST MATCH/i).count()) {
        throw new Error('Best Match action should not be displayed');
      }
      await Promise.all([
        filterPage.waitForNavigation({waitUntil:'domcontentloaded',timeout:25000}),
        resultPanel.locator('.sp-stock-search-choice').first().click()
      ]);
      const selectedUrl = new URL(filterPage.url());
      if (selectedUrl.searchParams.get('symbol') !== 'NASDAQ:MSFT') {
        throw new Error('Microsoft selected an unexpected symbol: ' + selectedUrl.href);
      }
      await form.locator('input').first().fill('Shopify');
      await form.locator('button[type="submit"],button').first().click();
      await resultPanel.locator('.sp-stock-search-choice').nth(1).waitFor({state:'visible',timeout:15000});
      const dualChoices=await resultPanel.locator('.sp-stock-search-choice').allTextContents();
      if(dualChoices.length!==2||!dualChoices.some(x=>x.includes('TSX'))||!dualChoices.some(x=>x.includes('NASDAQ'))||dualChoices.some(x=>/NYSE|OTC/.test(x))) throw new Error('Dual-listed Shopify did not show exactly TSX and NASDAQ choices: '+JSON.stringify(dualChoices));
      if(!(await filterPage.locator('#sp-terminal-benchmark').count())) throw new Error('Market benchmark selector is missing from the terminal');
      console.log('PASS filtered Microsoft lookup and separate TSX/NASDAQ Shopify choices; benchmark selector present');
    } catch (error) {
      failures.push('filtered Microsoft lookup: ' + (error && error.stack || error));
      console.error('FAIL filtered Microsoft lookup: ' + (error && error.message || error));
    } finally {
      await filterPage.close();
    }

    // A non-hard-coded company name exercises the live symbol-search service.
    const page = await browser.newPage();
    try {
      await page.goto(BASE + '/us/', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => typeof window.StockPilotResolveSymbol === 'function', { timeout: 20000 });
      const result = await page.evaluate(() => Promise.race([
        window.StockPilotResolveSymbol('Microsoft Corporation', 'NASDAQ'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Company-name lookup timed out after 20 seconds')), 20000))
      ]));
      if (result !== 'NASDAQ:MSFT') throw new Error('Microsoft resolved to ' + result);
      console.log('PASS live company-name lookup: Microsoft Corporation → NASDAQ:MSFT');
    } catch (error) {
      failures.push('live company-name lookup: ' + (error && error.stack || error));
      console.error('FAIL live company-name lookup: ' + (error && error.message || error));
    } finally {
      await page.close();
    }

    // Verify the standalone market dashboard can read the same published feed.
    const appPage = await browser.newPage();
    try {
      await appPage.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
      const feed = await appPage.evaluate(async () => {
        const response = await fetch('../data/picks.json?e2e=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) return { status: response.status };
        const data = await response.json();
        return { status: response.status, main: Array.isArray(data.main) ? data.main : [], penny: Array.isArray(data.penny) ? data.penny : [] };
      });
      if (feed.status !== 200) throw new Error('Standalone dashboard stock feed returned HTTP ' + feed.status);
      if (!feed.main.length && !feed.penny.length) throw new Error('Standalone dashboard feed returned no stock rows');
      await appPage.waitForFunction(() => document.querySelectorAll('#mainPicks .stock').length > 0, null, { timeout: 15000 });
      console.log('PASS standalone /app/ dashboard stock feed and rendered picks');
    } catch (error) {
      failures.push('standalone /app/ dashboard: ' + (error && error.stack || error));
      console.error('FAIL standalone /app/ dashboard: ' + (error && error.message || error));
    } finally {
      await appPage.close();
    }
  } finally {
    await browser.close();
  }

  if (failures.length) {
    console.error('\nEND-TO-END FAILURES\n' + failures.join('\n\n'));
    process.exit(1);
  }
  console.log('\nALL MARKET TERMINAL END-TO-END CHECKS PASSED');
})();
