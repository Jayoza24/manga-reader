import { useState, useEffect, useCallback } from "react";
import BookReader from "./BookReader.jsx";

const RECENT_KEY = "mangaReader.recentPaths";

export default function App() {
  const [pages, setPages] = useState(null);   // null = not opened yet
  const [dir, setDir] = useState("");
  const [pathInput, setPathInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState([]);

  // Zipper: download a remote chapter as a .zip
  const [zipUrl, setZipUrl] = useState("");
  const [zipping, setZipping] = useState(false);

  // Reading mode + fullscreen live here so the header owns all top controls.
  const [mode, setMode] = useState("book");
  const [isFs, setIsFs] = useState(false);

  useEffect(() => {
    try { setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || "[]")); } catch { /* ignore */ }
  }, []);

  // Keep our fullscreen state in sync with the browser (Esc, F11, etc.).
  useEffect(() => {
    const sync = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      document.documentElement.requestFullscreen?.();
    }
  }, []);

  // "f" toggles fullscreen from anywhere (but not while typing in an input).
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
      if (!typing && (e.key === "f" || e.key === "F")) { e.preventDefault(); toggleFullscreen(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen]);

  const open = useCallback(async (p) => {
    const target = (p ?? pathInput).trim();
    if (!target) return;
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: target }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Could not open folder.");
      setPages(data.pages);
      setDir(data.dir);
      // remember it
      const next = [data.dir, ...recent.filter((r) => r !== data.dir)].slice(0, 6);
      setRecent(next);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch (err) {
      setError(err.message.includes("Failed to fetch")
        ? "Can't reach the server. Is it running on port 4000? (npm run server)"
        : err.message);
      setPages(null);
    } finally {
      setLoading(false);
    }
  }, [pathInput, recent]);

  const close = () => { setPages(null); setError(""); };

  // Kick off a zip download. The server streams a .zip with a
  // Content-Disposition attachment, so a plain navigation triggers the save
  // dialog without leaving the page. We flash a short "Preparing…" state.
  const downloadZip = useCallback(() => {
    const target = zipUrl.trim();
    if (!target || zipping) return;
    setZipping(true);
    window.location.assign(`/api/archive?url=${encodeURIComponent(target)}`);
    setTimeout(() => setZipping(false), 4000);
  }, [zipUrl, zipping]);

  const folderName = dir ? dir.split(/[\\/]/).filter(Boolean).pop() : "";

  return (
    <div className="app">
      <header>
        <div className="brand">
          <span className="ttl">Reader</span>
          <span className="vol">{pages ? folderName : "Local book reader"}</span>
        </div>
        <div className="grow" />
        {pages && (
          <div className="modepill">
            <button className={mode === "book" ? "on" : ""} onClick={() => setMode("book")}>Book</button>
            <button className={mode === "scroll" ? "on" : ""} onClick={() => setMode("scroll")}>Scroll</button>
          </div>
        )}
        <button className="btn icon-btn" onClick={toggleFullscreen} title="Fullscreen (f)">
          <span className="ico">{isFs ? "⤡" : "⤢"}</span>
          <span className="label">{isFs ? "Exit" : "Fullscreen"}</span>
        </button>
        {pages && (
          <button className="btn icon-btn" onClick={close} title="Open another folder">
            <span className="ico">⌂</span>
            <span className="label">Open another</span>
          </button>
        )}
      </header>

      {!pages ? (
        <div className="gate">
          <div className="gatecard">
            <h1>Open a chapter</h1>
            <p>Paste the full path to a folder of page images on this machine.
               The server reads it and renders the pages like a book.</p>
            <div className="pathrow">
              <input
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && open()}
                placeholder="/home/jay/Downloads/chapter"
                autoFocus
              />
              <button className="btn" onClick={() => open()} disabled={loading}>
                {loading ? "Opening…" : "Open"}
              </button>
            </div>
            {loading && <div className="spinner" />}
            {error && <div className="err">{error}</div>}
            {recent.length > 0 && (
              <div className="recent">
                <div className="lbl">Recent</div>
                {recent.map((r) => (
                  <button key={r} onClick={() => { setPathInput(r); open(r); }}>{r}</button>
                ))}
              </div>
            )}

            <div className="divider"><span>or grab a chapter</span></div>

            <div className="zipper">
              <p className="zipnote">Paste a chapter page URL — the server downloads
                its images and hands you back a sorted <code>chapter.zip</code>.</p>
              <div className="pathrow">
                <input
                  value={zipUrl}
                  onChange={(e) => setZipUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && downloadZip()}
                  placeholder="https://example.com/manga/one-piece/chapter-1"
                />
                <button className="btn" onClick={downloadZip} disabled={zipping || !zipUrl.trim()}>
                  {zipping ? "Preparing…" : "Download ZIP"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <BookReader pages={pages} mode={mode} />
      )}
    </div>
  );
}
