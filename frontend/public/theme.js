// Sets the theme before the first paint. Dark is the default.
let theme = "dark";
try { theme = JSON.parse(localStorage.getItem("fireguard-ui-2") || "{}").state?.theme || theme; } catch {}
document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
