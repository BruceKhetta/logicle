// Applies the user's theme before the first paint, so the page never flashes
// the wrong theme while the React bundle loads. Loaded as a classic,
// render-blocking <script> from index.html's <head>: an inline script would
// be blocked by the shell's `script-src 'self'` CSP.
//
// Keep the storage key and resolution logic in sync with
// apps/frontend/components/providers/themeContext.tsx.
;(function () {
  try {
    var preference = window.localStorage.getItem('logicle.theme')
    if (preference !== 'light' && preference !== 'dark') preference = 'system'
    var dark =
      preference === 'dark' ||
      (preference === 'system' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    var root = document.documentElement
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {
    // localStorage can throw (privacy mode, disabled storage): keep light.
  }
})()
