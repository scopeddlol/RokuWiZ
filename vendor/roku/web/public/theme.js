// Apply the saved theme before first paint so there's no flash.
      try {
        var t = JSON.parse(localStorage.getItem("roku-remote:prefs") || "{}").state?.theme || "system";
        var dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
        document.documentElement.classList.toggle("dark", dark);
      } catch (e) {}
