import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import { applyTheme, loadAccent } from "./lib/theme";

// The app used to be called SOP-IT: carry its saved settings over once.
try {
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith("sop-it.")) continue;
    const next = "anysop." + k.slice("sop-it.".length);
    if (localStorage.getItem(next) === null) localStorage.setItem(next, localStorage.getItem(k)!);
  }
} catch { /* storage unavailable */ }

applyTheme(loadAccent());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
