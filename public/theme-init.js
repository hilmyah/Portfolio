// Applies the saved theme (or the OS theme) before the page is shown, so there is no white flash.
// A separate file instead of inline, so the Content-Security-Policy can stay script-src 'self'.
try {
  var t = localStorage.getItem("theme")
  if (t !== "light" && t !== "dark") t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  if (t === "dark") document.documentElement.classList.add("dark")
} catch (e) {
  // localStorage is blocked: the app uses the OS theme once it has loaded
}
