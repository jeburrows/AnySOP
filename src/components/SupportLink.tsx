import { openUrl } from "@tauri-apps/plugin-opener";

const URL = "https://buymeacoffee.com/jeburrows";

/** A small, quiet coffee cup in the header that opens the Buy Me a Coffee page in the user's browser. */
export default function SupportLink() {
  return (
    <button className="support" title="Enjoying AnySOP? Buy me a coffee" aria-label="Buy me a coffee (opens in your browser)"
      onClick={() => { void openUrl(URL).catch(() => { /* no browser available: nothing to do */ }); }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 9h12v5a5 5 0 01-5 5H9a5 5 0 01-5-5V9z" />
        <path d="M16 10.5h1.5a2.5 2.5 0 010 5H15.8" />
        <path d="M8 3.5c-.8 1 .8 1.5 0 2.5M12 3.5c-.8 1 .8 1.5 0 2.5" />
      </svg>
    </button>
  );
}
