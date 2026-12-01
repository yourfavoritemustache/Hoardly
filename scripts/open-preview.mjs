// Waits for the Cloudflare Pages check-run on a pushed commit, then offers to open the preview URL.
// Usage: node scripts/open-preview.mjs <sha>   (started in the background by .husky/pre-push)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function parsePreviewUrl(summary) {
  const m = summary.match(/Branch Preview URL:[\s\S]*?href='(https:\/\/[^']+)'/)
    ?? summary.match(/Preview URL:[\s\S]*?href='(https:\/\/[^']+)'/);
  return m?.[1] ?? null;
}

// Load .env vars into process.env (only missing keys, no overwrite).
function loadDotenv() {
  try {
    const text = readFileSync(new URL('../.env', import.meta.url), 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([\w]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
    }
  } catch { /* .env missing is fine, vars may come from the system env */ }
}
loadDotenv();

/** Sign in via Supabase REST API, return URL with session hash or the original URL on failure. */
export async function withAutoLogin(url) {
  const email = process.env.WEBSITE_USERNAME;
  const password = process.env.WEBSITE_PSW;
  const sbUrl = process.env.VITE_SUPABASE_URL;
  const sbKey = process.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  if (!email || !password || !sbUrl || !sbKey) return url;

  try {
    const res = await fetch(`${sbUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return url;
    const data = await res.json();
    if (!data.access_token) return url;
    const hash = `#access_token=${data.access_token}&refresh_token=${data.refresh_token}&expires_in=${data.expires_in}&expires_at=${data.expires_at}&token_type=bearer&type=magiclink`; // supabase-js drops the hash without expires_in
    return url + hash;
  } catch { return url; }
}

// shortcut: Windows-only dialog, swap for an OS check if you push from mac/linux.
async function ask(message, url) {
  const loginUrl = await withAutoLogin(url);
  execFileSync('powershell', ['-NoProfile', '-Command',
    "Add-Type -AssemblyName PresentationFramework; if ([System.Windows.MessageBox]::Show($env:MSG, 'Cloudflare preview', 'YesNo') -eq 'Yes') { Start-Process $env:URL }"],
    { env: { ...process.env, MSG: message, URL: loginUrl } });
}

async function main(sha) {
  for (let i = 0; i < 20; i++) { // ~5 min at 15s
    await new Promise((r) => setTimeout(r, 15_000));
    let run;
    try {
      const out = execFileSync('gh', ['api', `repos/{owner}/{repo}/commits/${sha}/check-runs`,
        '--jq', '.check_runs[] | select(.name == "Cloudflare Pages")'], { encoding: 'utf8' });
      run = out.trim() && JSON.parse(out);
    } catch { continue; } // commit not on remote yet, or transient gh error
    if (!run || run.status !== 'completed') continue;
    const url = parsePreviewUrl(run.output?.summary ?? '');
    if (run.conclusion === 'success' && url) return ask(`Deploy ready for ${sha.slice(0, 7)}.\nOpen ${url}?`, url);
    return ask(`Cloudflare deploy ${run.conclusion} for ${sha.slice(0, 7)}.\nOpen the logs?`, run.details_url);
  }
}

if (process.argv[2]) main(process.argv[2]);
