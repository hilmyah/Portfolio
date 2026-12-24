// bait: shows the requested path on the "nice try" page.
// Uses textContent only, so the URL is always shown as text and never parsed as HTML.
document.addEventListener("DOMContentLoaded", function () {
  var el = document.getElementById("requested")
  if (el) el.textContent = ("GET " + location.pathname + location.search).slice(0, 160)
})
