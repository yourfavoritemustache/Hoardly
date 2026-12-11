# Chrome extension: set up

The extension isn't on the Chrome Web Store: build it, then load it in Chrome yourself.

## 1. Build

From the repo folder, with the Supabase project's URL and publishable key (Supabase → Settings → API; in `.env` they are `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY`).

PowerShell:

```powershell
$env:SUPABASE_URL = "https://<project ref>.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = "sb_publishable_..."
npm run build:extension:chrome
```

Bash:

```sh
SUPABASE_URL=https://<project ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... npm run build:extension:chrome
```

The build lands in `dist/chrome/prod`. Without the two variables it talks to a local Supabase (`supabase start`), and sign-in fails if none is running.

## 2. Load in Chrome

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. **Load unpacked** → pick the `dist/chrome/prod` folder
4. Pin Hoardly from the puzzle-piece menu

## 3. Sign in

Click the Hoardly icon and sign in with email and password (and the TOTP code, if it's on). You stay signed in: the session is kept in the extension's storage, also after closing Chrome.

## Use

- On any page, click the icon or press **Ctrl+Shift+S**. The popup shows the page's title, cover and URL; set Note, Collection, Tags and Reminder, then **Save**. Enter in the Tags field also saves.
- A page you already saved opens its Bookmark for editing, instead of saving a Duplicate.
- Shortcut not working? Another extension may own it: set it at `chrome://extensions/shortcuts`.

## Update

Pull, build again (step 1), then click the reload arrow on Hoardly's card in `chrome://extensions`. You stay signed in.
