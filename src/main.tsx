import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

const SPA_REDIRECT_KEY = "__spa_redirect_path__";

const restoreRedirectedPath = () => {
	const redirectedPath = window.sessionStorage.getItem(SPA_REDIRECT_KEY);
	if (!redirectedPath) return;

	window.sessionStorage.removeItem(SPA_REDIRECT_KEY);
	if (window.location.pathname === "/" && window.location.search === "" && window.location.hash === "") {
		window.history.replaceState(null, "", redirectedPath);
	}
};

restoreRedirectedPath();

createRoot(document.getElementById("root")!).render(<App />);
