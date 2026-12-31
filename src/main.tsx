import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { TitleTips, ToastProvider } from "./ui";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/ui.css";
import "./styles/app.css";
import "./styles/picker.css";
import "./styles/diff.css";
import "./styles/settings.css";

// The webview has a menu of its own (Reload, Inspect…) that makes no sense in an app. It stays where it
// is useful: in text fields and on text that can be selected.
document.addEventListener("contextmenu", (e) => {
  if (e.defaultPrevented) return;
  const el = e.target instanceof Element ? e.target : null;
  if (!el?.closest("input, textarea, [contenteditable], .selectable, .diff-body")) e.preventDefault();
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ToastProvider>
      <App />
      <TitleTips />
    </ToastProvider>
  </React.StrictMode>,
);
