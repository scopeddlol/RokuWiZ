// Apply the saved theme and room colour before first paint, so nothing flashes.
try {
  var saved = localStorage.getItem("goku:prefs") || localStorage.getItem("roku-remote:prefs") || "{}";
  var t = (JSON.parse(saved).state || {}).theme || "system";
  var dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  var room = JSON.parse(localStorage.getItem("goku:room") || "{}");
  for (var name in room) document.documentElement.style.setProperty(name, room[name]);
} catch (e) {}
