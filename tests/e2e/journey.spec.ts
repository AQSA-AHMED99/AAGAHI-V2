import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

declare global {
  interface Window {
    __locationRequestCount: number;
  }
}

test('login page exposes citizen and lawyer journeys and has no serious accessibility violations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Continue with AAGAHI')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try Citizen Demo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try Lawyer Demo' })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((violation) =>
    violation.impact === 'critical' || violation.impact === 'serious'
  );
  expect(serious).toEqual([]);
});

test('citizen demo opens the judge-ready dashboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try Citizen Demo' }).click();
  await expect(page.getByText('Try the Rawalpindi Tenant Notice Case')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Sample Case' })).toBeVisible();
});

test('location is user-entered at registration and current lookup is click-only', async ({ page }) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        geminiConfigured: false,
        serpApiConfigured: false,
        locationGeocodingConfigured: true,
      }),
    })
  );
  await page.route('**/api/location/reverse-geocode', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        city: 'Rawalpindi',
        province: 'Punjab',
        country: 'Pakistan',
        provider: 'Google Maps',
      }),
    })
  );
  await page.addInitScript(() => {
    window.__locationRequestCount = 0;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition(success: (position: { coords: { latitude: number; longitude: number } }) => void) {
          window.__locationRequestCount += 1;
          success({
            coords: {
              latitude: 33.6844,
              longitude: 73.0479,
            },
          });
        },
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Full name').fill('Rawalpindi Test Citizen');
  await page.getByLabel('Email address').fill(`rawalpindi-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('Password123!');
  await page.getByLabel('Province / Territory (optional)').selectOption('Punjab');
  await page.getByLabel('City / District (optional)').fill('Rawalpindi');
  await page.getByRole('button', { name: 'Register as citizen' }).click();
  await expect(page.getByText('Rawalpindi, Punjab')).toBeVisible();
  await expect(page.getByText('Profile location: Rawalpindi, Punjab')).toBeVisible();
  await expect(page.getByText(/coordinates go to AAGAHI's server/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Google Privacy Policy' })).toHaveAttribute('href', 'https://policies.google.com/privacy');
  expect(await page.evaluate(() => window.__locationRequestCount)).toBe(0);

  await page.getByRole('button', { name: 'Use current location' }).click();
  await expect(page.getByText(/Current location \(approx\.\): Rawalpindi, Punjab, Pakistan · Profile location: Rawalpindi, Punjab/)).toBeVisible();
  expect(await page.evaluate(() => window.__locationRequestCount)).toBe(1);
});

test('Legal Research interface follows the selected Roman Urdu language', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try Citizen Demo' }).click();
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  if ((page.viewportSize()?.width || 1280) < 1024) {
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await page.getByRole('button', { name: 'Profile & Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Roman Urdu', exact: true }).click();
    await menuButton.click();
  } else {
    await page.getByRole('button', { name: 'Roman', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Legal Research', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Tasdeeq-shuda AI Qanooni Tehqeeq aur Qanoon Talaash' })).toBeVisible();
  await expect(page.getByText('Ilaqa Lazmi Chunein')).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI se Qanooni Tehqeeq' })).toBeVisible();
  await page.getByRole('button', { name: 'Qanooni Record Mein Talaash' }).click();

  const topicFilter = page.locator('select').nth(1);
  await expect(topicFilter.locator('option').first()).toHaveText('Tamam Mozuaat');
  await expect(topicFilter.locator('option').last()).not.toHaveText('Women’s rights');
  await expect(page.locator('select').nth(2).locator('option[value="all"]')).toHaveText('Tamam Active Haisiyat');
});
