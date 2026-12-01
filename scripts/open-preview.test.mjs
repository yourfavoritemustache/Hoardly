import { expect, test, vi } from 'vitest';
import { parsePreviewUrl, withAutoLogin } from './open-preview.mjs';

test('prefers the branch preview URL from the Cloudflare check-run summary', () => {
  const summary = "<strong>Preview URL:</strong></td><td>\n<a href='https://a3ec26f2.x.pages.dev'>x</a>\n"
    + "<strong>Branch Preview URL:</strong></td><td>\n<a href='https://f013-x.x.pages.dev'>y</a>";
  expect(parsePreviewUrl(summary)).toBe('https://f013-x.x.pages.dev');
  expect(parsePreviewUrl("Preview URL: <a href='https://a.pages.dev'>")).toBe('https://a.pages.dev');
  expect(parsePreviewUrl('Deploy failed')).toBeNull();
});

test('withAutoLogin returns plain url when env vars are missing', async () => {
  const orig = { ...process.env };
  delete process.env.WEBSITE_USERNAME;
  delete process.env.WEBSITE_PSW;
  try {
    expect(await withAutoLogin('https://x.pages.dev')).toBe('https://x.pages.dev');
  } finally {
    Object.assign(process.env, orig);
  }
});

test('withAutoLogin appends token hash on successful auth', async () => {
  const orig = { ...process.env };
  process.env.WEBSITE_USERNAME = 'u@e.co';
  process.env.WEBSITE_PSW = 'pw';
  process.env.VITE_SUPABASE_URL = 'https://sb.test';
  process.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY = 'key';

  const mockFetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, expires_at: 1700000000 }),
  });
  vi.stubGlobal('fetch', mockFetch);

  try {
    const result = await withAutoLogin('https://x.pages.dev');
    expect(result).toBe('https://x.pages.dev#access_token=at&refresh_token=rt&expires_in=3600&expires_at=1700000000&token_type=bearer&type=magiclink');
    expect(mockFetch).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
    Object.assign(process.env, orig);
  }
});
