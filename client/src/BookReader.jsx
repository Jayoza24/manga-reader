import { useState, useMemo, useRef, useEffect, useCallback } from "react";

// Build "views": each view is one open-book spread.
//  - cover (index 0) alone
//  - a landscape page is its own spread view
//  - two consecutive singles pair into one left+right view
function buildViews(pages) {
  const views = [];
  if (!pages.length) return views;
  views.push({ type: "cover", idx: [0] });
  let i = 1;
  while (i < pages.length) {
    if (pages[i].spread) { views.push({ type: "spread", idx: [i] }); i++; continue; }
    if (i + 1 < pages.length && !pages[i + 1].spread) {
      views.push({ type: "pair", idx: [i, i + 1] }); i += 2;
    } else {
      views.push({ type: "single", idx: [i] }); i++;
    }
  }
  return views;
}

const hasRight = (vw) => vw && (vw.type === "pair" || vw.type === "spread");

// Track a CSS media query as React state.
function useMediaQuery(query) {
  const [matches, setMatches] = useState(
    () => typeof matchMedia !== "undefined" && matchMedia(query).matches
  );
  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const mq = matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

export default function BookReader({ pages, mode = "book" }) {
  const singlePage = useMediaQuery("(max-width: 640px)");
  const views = useMemo(() => buildViews(pages), [pages]);

  const [v, setV] = useState(0);       // current spread (shared by both layouts)
  const [half, setHalf] = useState(0); // mobile: 0 = left/solo page, 1 = right page
  const [flip, setFlip] = useState(null);
  const animating = useRef(false);
  const stageRef = useRef(null);
  const bookRef = useRef(null);

  const reduceMotion =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DUR = reduceMotion ? 1 : 480;

  const vClamped = Math.min(v, views.length - 1);
  const view = views[vClamped] || views[0];

  // ---- zoom & pan (both layouts) ----
  const MAX_ZOOM = 4;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef(null);

  const applyZoomPan = useCallback((z, p) => {
    zoomRef.current = z; panRef.current = p;
    setZoom(z); setPan(p);
  }, []);
  const resetZoom = useCallback(() => applyZoomPan(1, { x: 0, y: 0 }), [applyZoomPan]);
  const anchorRect = () => (bookRef.current || stageRef.current)?.getBoundingClientRect();

  // ---- mobile pager geometry ----
  const [stageW, setStageW] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 0));
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth));
    ro.observe(el);
    setStageW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const pageW = Math.round(stageW * 0.88);          // page width (rest = peek of sibling)
  const pad = Math.round((stageW - pageW) / 2);     // side margin that creates the peek
  const innerX = (h) => pad - h * pageW;            // inner offset to focus a given half

  // Reset the focused half when switching to the phone layout.
  useEffect(() => { setHalf(0); }, [singlePage]);

  // ---- preload neighbours ----
  useEffect(() => {
    const want = new Set();
    for (let d = -3; d <= 3; d++) { const j = vClamped + d; if (views[j]) views[j].idx.forEach((k) => want.add(k)); }
    want.forEach((k) => { const im = new Image(); im.src = pages[k].url; });
  }, [vClamped, views, pages]);

  // ---- navigation ----
  const go = useCallback((dir) => {
    if (singlePage) {
      if (animating.current) return;
      const cur = views[vClamped];
      // pan within the current spread (left ↔ right page)
      if (dir > 0 && hasRight(cur) && half === 0) { setHalf(1); return; }
      if (dir < 0 && half === 1) { setHalf(0); return; }
      // otherwise turn a page to the adjacent spread (lands on its left page)
      const toV = vClamped + dir;
      if (toV < 0 || toV >= views.length) return;
      animating.current = true;
      resetZoom();
      setTurn({ from: cur, fromHalf: half, phase: "start" }); // page that slides away
      setV(toV); setHalf(0);
      requestAnimationFrame(() => requestAnimationFrame(() => setTurn((t) => t && { ...t, phase: "run" })));
      setTimeout(() => { setTurn(null); animating.current = false; }, DUR);
      return;
    }
    if (animating.current) return;
    const target = vClamped + dir;
    if (target < 0 || target >= views.length) return;
    animating.current = true;
    resetZoom();

    const cur = views[vClamped], nxt = views[target];
    const fwd = dir > 0;
    const front = fwd
      ? pages[(cur.type === "pair") ? cur.idx[1] : cur.idx[0]].url
      : pages[cur.idx[0]].url;
    const back = fwd
      ? pages[nxt.idx[0]].url
      : pages[(nxt.type === "pair") ? nxt.idx[1] : nxt.idx[nxt.idx.length - 1]].url;

    setFlip({ dir, front, back, target, phase: "start" });
    requestAnimationFrame(() => requestAnimationFrame(() => setFlip((f) => f && { ...f, phase: "run" })));

    setTimeout(() => {
      setV(target);
      setFlip(null);
      animating.current = false;
    }, DUR);
  }, [singlePage, half, vClamped, views, pages, DUR, resetZoom]);

  // Turning a page (or leaving book mode) snaps the zoom back to fit.
  useEffect(() => { resetZoom(); }, [v, half, mode, resetZoom]);

  // keyboard
  useEffect(() => {
    if (mode !== "book") return;
    const onKey = (e) => {
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      if (e.key === "0") { e.preventDefault(); resetZoom(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, go, resetZoom]);

  // Wheel = zoom toward the cursor (bound natively so we can preventDefault).
  useEffect(() => {
    if (mode !== "book") return;
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e) => {
      const rect = anchorRect();
      if (!rect) return;
      e.preventDefault();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);
      const z0 = zoomRef.current;
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      const z1 = Math.min(MAX_ZOOM, Math.max(1, z0 * factor));
      if (z1 === z0) return;
      if (z1 === 1) return applyZoomPan(1, { x: 0, y: 0 });
      const r = z1 / z0;
      const p0 = panRef.current;
      applyZoomPan(z1, { x: p0.x + cx * (1 - r), y: p0.y + cy * (1 - r) });
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [mode, applyZoomPan]);

  // ---- touch gestures: pinch to zoom, drag to pan (zoomed), swipe to turn ----
  const touch = useRef(null);
  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      touch.current = { kind: "pinch", dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z0: zoomRef.current };
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      touch.current = zoomRef.current > 1
        ? { kind: "pan", x: t.clientX, y: t.clientY, ox: panRef.current.x, oy: panRef.current.y }
        : { kind: "swipe", x: t.clientX, y: t.clientY };
    }
  };
  const onTouchMove = (e) => {
    const g = touch.current;
    if (!g) return;
    if (g.kind === "pinch" && e.touches.length >= 2) {
      const [a, b] = e.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const z0 = zoomRef.current;
      const z1 = Math.min(MAX_ZOOM, Math.max(1, g.z0 * (dist / g.dist)));
      if (z1 === 1) return applyZoomPan(1, { x: 0, y: 0 });
      const rect = anchorRect();
      const mx = (a.clientX + b.clientX) / 2 - (rect.left + rect.width / 2);
      const my = (a.clientY + b.clientY) / 2 - (rect.top + rect.height / 2);
      const r = z1 / z0;
      const p0 = panRef.current;
      applyZoomPan(z1, { x: p0.x + mx * (1 - r), y: p0.y + my * (1 - r) });
    } else if (g.kind === "pan") {
      const t = e.touches[0];
      applyZoomPan(zoomRef.current, { x: g.ox + (t.clientX - g.x), y: g.oy + (t.clientY - g.y) });
    }
  };
  const onTouchEnd = (e) => {
    const g = touch.current;
    if (g && g.kind === "swipe" && mode === "book" && zoomRef.current <= 1) {
      const dx = e.changedTouches[0].clientX - g.x;
      if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
    }
    if (e.touches.length === 0) touch.current = null;
  };

  // ---- mouse drag to pan (zoomed in only; touch handled above) ----
  const onPointerDown = (e) => {
    if (e.pointerType === "touch" || zoomRef.current <= 1) return;
    dragRef.current = { x: e.clientX, y: e.clientY, ox: panRef.current.x, oy: panRef.current.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    applyZoomPan(zoomRef.current, { x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) });
  };
  const onPointerUp = () => { dragRef.current = null; };

  // tap left/right half to turn (when not zoomed)
  const tapTurn = (e) => {
    if (zoomRef.current > 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    (e.clientX < r.left + r.width / 2) ? go(-1) : go(1);
  };
  const onDoubleTap = () => { if (zoomRef.current > 1) resetZoom(); };

  // ---- footer helpers ----
  const curPage = singlePage ? view.idx[Math.min(half, view.idx.length - 1)] : view.idx[0];
  const lastPage = singlePage ? curPage : view.idx[view.idx.length - 1];
  const pageLabel = () =>
    (curPage === lastPage ? curPage + 1 : `${curPage + 1}–${lastPage + 1}`) + " / " + pages.length;
  const progress = singlePage
    ? curPage / Math.max(1, pages.length - 1)
    : vClamped / Math.max(1, views.length - 1);
  const scrubTo = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = (e.clientX - r.left) / r.width;
    if (singlePage) {
      const page = Math.max(0, Math.min(pages.length - 1, Math.round(p * (pages.length - 1))));
      const j = views.findIndex((vw) => vw.idx.includes(page));
      if (j >= 0) { setV(j); setHalf(views[j].type === "pair" && views[j].idx[1] === page ? 1 : 0); }
    } else {
      setV(Math.max(0, Math.min(views.length - 1, Math.round(p * (views.length - 1)))));
    }
  };

  // ---- desktop leaf rendering ----
  const sideImg = (srcView, which) => {
    if (!srcView) return null;
    if (srcView.type === "spread") return <img className="spreadhalf" src={pages[srcView.idx[0]].url} alt="" />;
    if (which === "left") {
      if (srcView.type === "pair") return <img src={pages[srcView.idx[0]].url} alt="" />;
      return null;
    }
    const ix = srcView.type === "pair" ? srcView.idx[1] : srcView.idx[0];
    return <img src={pages[ix].url} alt="" />;
  };
  const tgtView = flip ? views[flip.target] : null;
  const leftView = flip ? (flip.dir > 0 ? view : tgtView) : view;
  const rightView = flip ? (flip.dir > 0 ? tgtView : view) : view;
  const isSpread = (vw) => vw && vw.type === "spread";
  const showSpread = isSpread(leftView) || isSpread(rightView);
  const leftVisible = !!leftView && (leftView.type === "pair" || leftView.type === "spread");

  // ---- one mobile spread panel's inner content ----
  const panelContent = (w) => {
    if (w.type === "pair") {
      return (
        <>
          <div className="mpage" style={{ width: pageW + "px" }}>
            <img src={pages[w.idx[0]].url} loading="lazy" alt={"Page " + (w.idx[0] + 1)} />
            <span className="spine right" />
          </div>
          <div className="mpage" style={{ width: pageW + "px" }}>
            <img src={pages[w.idx[1]].url} loading="lazy" alt={"Page " + (w.idx[1] + 1)} />
            <span className="spine left" />
          </div>
        </>
      );
    }
    if (w.type === "spread") {
      // one wide image we pan across (left half → right half)
      return (
        <div className="mpage spread" style={{ width: pageW * 2 + "px" }}>
          <img src={pages[w.idx[0]].url} loading="lazy" alt={"Page " + (w.idx[0] + 1)} />
        </div>
      );
    }
    return (
      <div className="mpage" style={{ width: pageW + "px" }}>
        <img src={pages[w.idx[0]].url} loading="lazy" alt={"Page " + (w.idx[0] + 1)} />
      </div>
    );
  };

  const slide = "transform .42s cubic-bezier(.4,0,.2,1)";

  return (
    <>
      <div
        className="stage"
        ref={stageRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {mode !== "book" ? (
          <div className="scroller">
            {pages.map((p, i) => (
              <img key={p.url} className={p.spread ? "spread" : ""} src={p.url} loading="lazy" alt={"Page " + (i + 1)} />
            ))}
          </div>
        ) : singlePage ? (
          // ---------- MOBILE: pan within a spread, page-turn between spreads ----------
          <div
            className="mzoom"
            onClick={tapTurn}
            onDoubleClick={onDoubleTap}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          >
            {/* base layer — the current (or, mid-turn, the destination) spread */}
            <div className="mspread">
              <div
                className="minner"
                style={{ transform: `translateX(${innerX(half)}px)`, transition: (turn || zoom > 1) ? "none" : slide }}
              >
                {panelContent(view)}
              </div>
            </div>

            {/* overlay layer — the page being turned, slides away to the left */}
            {turn && (
              <div
                className="mspread mturn"
                style={{ transform: `translateX(${turn.phase === "run" ? -stageW : 0}px)`, transition: slide }}
              >
                <div className="minner" style={{ transform: `translateX(${innerX(turn.fromHalf)}px)` }}>
                  {panelContent(turn.from)}
                </div>
              </div>
            )}
          </div>
        ) : (
          // ---------- DESKTOP: open-book page flip ----------
          <>
            <button className="nav prev" onClick={() => go(-1)} disabled={v <= 0} aria-label="Previous">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M15 5l-7 7 7 7" /></svg>
            </button>

            <div
              className={"book" + (showSpread ? " show-spread" : "")}
              ref={bookRef}
              onClick={tapTurn}
              onDoubleClick={onDoubleTap}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                cursor: zoom > 1 ? (dragRef.current ? "grabbing" : "grab") : "auto",
                transition: flip ? "none" : "transform .08s ease-out",
              }}
            >
              <div className="leaf left" style={{ visibility: leftVisible ? "visible" : "hidden" }}>
                <div className="stack" />{sideImg(leftView, "left")}<div className="gutter" />
              </div>
              <div className="leaf right">
                <div className="stack" />{sideImg(rightView, "right")}<div className="gutter" />
              </div>

              {flip && (
                <div
                  className={"flipper" + (flip.dir < 0 ? " left-origin" : "")}
                  style={{
                    right: flip.dir > 0 ? 0 : "auto",
                    left: flip.dir > 0 ? "auto" : 0,
                    transform:
                      flip.phase === "run"
                        ? `rotateY(${flip.dir > 0 ? -178 : 178}deg)`
                        : "rotateY(0deg)",
                  }}
                >
                  <div className="face front"><img src={flip.front} alt="" /></div>
                  <div className="face back"><img src={flip.back} alt="" /></div>
                  <div className="shade" style={{ background: flip.phase === "run" ? "rgba(0,0,0,.22)" : "rgba(0,0,0,0)" }} />
                </div>
              )}
            </div>

            <button className="nav next" onClick={() => go(1)} disabled={v >= views.length - 1} aria-label="Next">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </>
        )}
      </div>

      {mode === "book" && (
        <footer>
          <span className="counter">{pageLabel()}</span>
          <div className="track" onClick={scrubTo}>
            <div className="fill" style={{ width: progress * 100 + "%" }} />
          </div>
          <span className="hint">← → or tap edges · scroll to zoom · drag to pan · 0 to reset</span>
        </footer>
      )}
    </>
  );
}
