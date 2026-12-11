import { icon } from "./layout";

export function markLoadedImages(): void {
  for (const im of document.querySelectorAll<HTMLImageElement>(".cell img")) {
    if (im.classList.contains("is-loaded")) continue;
    if (im.complete && im.naturalWidth > 0) {
      im.classList.add("is-loaded");
      continue;
    }
    im.addEventListener("load", () => im.classList.add("is-loaded"), { once: true });
    im.addEventListener("error", () => im.classList.add("is-loaded"), { once: true });
  }
}

function ladderFor(frame: HTMLImageElement): { w: number; url: string }[] {
  const out: { w: number; url: string }[] = [];
  const pic = frame.closest("picture");
  if (!pic) return out;
  for (const s of pic.querySelectorAll<HTMLSourceElement>('source[type="image/webp"]')) {
    for (const part of (s.getAttribute("srcset") || "").split(",")) {
      const m = /^\s*(\S+)\s+(\d+)w\s*$/.exec(part);
      if (m) out.push({ url: m[1]!, w: Number(m[2]) });
    }
  }
  return out;
}

function aspectOf(frame: HTMLImageElement): number | null {
  if (frame.naturalWidth > 0 && frame.naturalHeight > 0) {
    return frame.naturalWidth / frame.naturalHeight;
  }
  const m = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(frame.style.aspectRatio || "");
  return m ? Number(m[1]) / Number(m[2]) : null;
}

function lightboxSrc(frame: HTMLImageElement): string {
  const original = frame.dataset.full ?? "";
  if (!original) return "";

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) return original;
  const EDGE_W = 0.92;
  const EDGE_H = 0.86;
  const ar = aspectOf(frame);
  const cssW = ar
    ? Math.min(EDGE_W * window.innerWidth, EDGE_H * window.innerHeight * ar)
    : EDGE_W * window.innerWidth;
  const px = Math.ceil(cssW * (window.devicePixelRatio || 1));

  const ladder = ladderFor(frame).sort((a, b) => a.w - b.w);
  return ladder.find((c) => c.w >= px)?.url ?? original;
}

export function initLightbox(): () => void {
  markLoadedImages();
  document.addEventListener("contextmenu", (e) => {
    const el = e.target as HTMLElement;
    if (el.tagName === "IMG") e.preventDefault();
  });
  document.addEventListener("dragstart", (e) => {
    const el = e.target as HTMLElement;
    if (el.tagName === "IMG") e.preventDefault();
  });

  const box = document.createElement("dialog");
  box.className = "lb";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Photo viewer");
  box.hidden = true;
  // The hidden dialog has no image request until show() assigns a real frame.
  box.innerHTML = `<div class="lb__bar">
                     <p class="lb__cap" aria-live="polite"></p>
                     <button class="lb__zoom" type="button" aria-pressed="false" hidden>${icon("zoom", 16)}<span class="lb__zoom-label">Zoom in</span></button>
                     <button class="lb__x" type="button">Close${icon("close", 16)}</button>
                   </div>
                   <div class="lb__viewport">
                     <div class="lb__stage" hidden><img class="lb__img" alt="" draggable="false" /></div>
                     <div class="lb__feedback">
                       <p class="lb__status" role="status" aria-atomic="true"></p>
                       <button class="lb__retry" type="button" hidden>Retry photograph</button>
                     </div>
                   </div>
                   <div class="lb__steps">
                     <button class="lb__nav lb__nav--p" type="button">${icon("arrow-left", 16)}Previous</button>
                     <div class="lb__strip" role="group" aria-label="Nearby photographs" hidden></div>
                     <button class="lb__nav lb__nav--n" type="button">Next${icon("arrow-right", 16)}</button>
                   </div>`;
  document.body.appendChild(box);

  let img = box.querySelector<HTMLImageElement>(".lb__img")!;
  const stage = box.querySelector<HTMLElement>(".lb__stage")!;
  const zoomButton = box.querySelector<HTMLButtonElement>(".lb__zoom")!;
  const zoomLabel = zoomButton.querySelector<HTMLElement>(".lb__zoom-label")!;
  const status = box.querySelector<HTMLElement>(".lb__status")!;
  const retry = box.querySelector<HTMLButtonElement>(".lb__retry")!;
  const closeButton = box.querySelector<HTMLButtonElement>(".lb__x")!;
  const cap = box.querySelector<HTMLElement>(".lb__cap")!;
  const viewport = box.querySelector<HTMLElement>(".lb__viewport")!;
  const strip = box.querySelector<HTMLElement>(".lb__strip")!;
  let frames: HTMLImageElement[] = [];
  let at = 0;
  let returnFocus: HTMLElement | null = null;
  let returnFrameUrl: string | null = null;
  let backgroundWasInert = false;
  let previousOverflow = "";
  const background = document.getElementById("app");

  const pad2 = (n: number) => String(n).padStart(2, "0");

  function wallFrames(): HTMLImageElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>(".pf-cell"))
      .filter((c) => !c.hidden && !c.closest('details:not([open])'))
      .sort((a, b) => Number(a.dataset.n) - Number(b.dataset.n))
      .map((c) => c.querySelector<HTMLImageElement>(".cell img[data-full]"))
      .filter((x): x is HTMLImageElement => !!x);
  }

  function paintStrip(): void {
    const restoreFocus = strip.contains(document.activeElement);
    strip.hidden = frames.length < 2;
    if (strip.hidden) {
      strip.replaceChildren();
      return;
    }
    const start = Math.max(0, Math.min(at - 2, frames.length - 5));
    strip.replaceChildren(...frames.slice(start, start + 5).map((frame, offset) => {
      const index = start + offset;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lb__thumb";
      button.dataset.index = String(index);
      button.setAttribute("aria-label", `View photograph ${index + 1}: ${frame.alt}`);
      if (index === at) button.setAttribute("aria-current", "true");
      const thumbnail = new Image();
      thumbnail.alt = "";
      thumbnail.draggable = false;
      thumbnail.src = frame.currentSrc || ladderFor(frame)[0]?.url || frame.src;
      button.append(thumbnail);
      return button;
    }));
    if (restoreFocus) strip.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus();
  }

  function show(i: number): void {
    if (!frames.length) return;
    at = (i + frames.length) % frames.length;
    const f = frames[at];
    zoomed = false;
    applyZoom();
    if (document.activeElement === retry || document.activeElement === zoomButton) closeButton.focus();
    stage.hidden = true;
    zoomButton.hidden = true;
    retry.hidden = true;
    status.textContent = "Loading photograph…";

    // A late load or error belongs to its own image, even after rapid navigation.
    const next = new Image();
    next.className = "lb__img";
    next.alt = f.dataset.alt || f.alt;
    next.draggable = false;
    img.replaceWith(next);
    img = next;
    next.onload = () => {
      if (img !== next || box.hidden) return;
      status.textContent = "";
      stage.hidden = false;
      zoomButton.hidden = false;
    };
    next.onerror = () => {
      if (img !== next || box.hidden) return;
      status.textContent = "This photograph couldn’t load.";
      retry.hidden = false;
    };
    next.src = lightboxSrc(f);
    const cell = f.closest<HTMLElement>(".pf-cell");
    const totalVisible = frames.length;
    // Descriptions belong to the image's alt attribute, never a visible caption.
    const position = cell ? Number(cell.dataset.n) : at + 1;
    cap.textContent = `${pad2(position)} / ${pad2(totalVisible)}`;
    paintStrip();
  }

  function open(target: HTMLImageElement): void {
    if (box.hidden) {
      returnFocus = target.closest<HTMLElement>('.photo-trigger, [role="button"]')
        ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      returnFrameUrl = target.dataset.full ?? null;
      backgroundWasInert = background?.inert ?? false;
      previousOverflow = document.body.style.overflow;
    }
    const fromWall = !!target.closest(".pf-cell");
    frames = fromWall
      ? wallFrames()
      : Array.from(document.querySelectorAll<HTMLImageElement>(".cell img[data-full]"));
    box.querySelectorAll<HTMLButtonElement>(".lb__nav").forEach(button => { button.hidden = frames.length < 2; });
    show(Math.max(0, frames.indexOf(target)));
    box.hidden = false;
    box.showModal();
    document.body.style.overflow = "hidden";
    if (background) background.inert = true;
    closeButton.focus();
  }
  let zoomed = false;
  let panX = 0, panY = 0;

  function pan(x: number, y: number): void {
    const maxX = Math.max(0, img.offsetWidth - viewport.clientWidth / 2) / 2;
    const maxY = Math.max(0, img.offsetHeight - viewport.clientHeight / 2) / 2;
    panX = Math.min(maxX, Math.max(-maxX, x));
    panY = Math.min(maxY, Math.max(-maxY, y));
    img.style.transform = `translate(${panX}px, ${panY}px)`;
  }

  async function sharpenZoom(): Promise<void> {
    const original = frames[at]?.dataset.full;
    const showing = img;
    if (!original || new URL(original, document.baseURI).href === showing.src) return;

    const sharper = new Image();
    sharper.src = original;
    try {
      await sharper.decode();
      if (img !== showing || box.hidden) return;
      showing.src = sharper.src;
    } catch {
      if (img === showing && zoomed && !box.hidden) status.textContent = "Full detail unavailable. Preview shown.";
    }
  }

  retry.addEventListener("click", () => show(at));
  const applyZoom = () => {
    panX = panY = 0;
    img.style.transform = "";
    zoomLabel.textContent = zoomed ? "Zoom out" : "Zoom in";
    zoomButton.setAttribute("aria-pressed", String(zoomed));
    stage.classList.toggle("is-zoomed", zoomed);
    if (!stage.hidden) status.textContent = "";
  };

  function close(): void {
    if (box.hidden) return;
    box.close();
    box.hidden = true;
    img.removeAttribute("src");
    strip.replaceChildren();
    document.body.style.overflow = previousOverflow;
    if (background) background.inert = backgroundWasInert;
    const replacement = returnFrameUrl
      ? [...document.querySelectorAll<HTMLImageElement>('.cell img[data-full]')]
          .find(frame => frame.dataset.full === returnFrameUrl)?.closest<HTMLElement>('.photo-trigger, [role="button"]')
      : null;
    const focusTarget = returnFocus?.isConnected ? returnFocus : replacement;
    const more = focusTarget?.closest<HTMLDetailsElement>('details');
    if (more && !more.open) more.open = true;
    focusTarget?.focus({ preventScroll: true });
    zoomed = false;
    img.style.transform = "";
    stage.classList.remove("is-zoomed");
  }
  box.style.touchAction = "none";

  const SLOP = 10;
  const COMMIT = 48;
  const DISMISS = 90;

  let drag: { id: number; x0: number; y0: number; panX: number; panY: number; axis: "" | "x" | "y" } | null = null;
  let dragClickPointer: number | null = null;
  document.addEventListener("pointerdown", () => { dragClickPointer = null; }, true);

  box.addEventListener("pointerdown", (e) => {
    if (drag || e.button !== 0 || (e.pointerType !== "touch" && !zoomed)) return;
    if (!(e.target as Element).closest(".lb__viewport")) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, panX, panY, axis: "" };
  });

  box.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.axis) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      drag.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    }
    if (zoomed) {
      pan(drag.panX + dx / 2, drag.panY + dy / 2);
    } else if (drag.axis === "x") {
      img.style.transform = `translateX(${dx}px)`;
    }
  });

  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { x0, y0, axis } = drag;
    const dx = e.clientX - x0;
    const dy = e.clientY - y0;
    drag = null;
    if (!axis) return;
    dragClickPointer = e.pointerId;
    if (zoomed) return;
    img.style.transform = "";
    if (axis === "y") {
      if (dy >= DISMISS) close();
      return;
    }
    if (frames.length > 1 && Math.abs(dx) >= COMMIT) show(dx < 0 ? at + 1 : at - 1);
  };
  box.addEventListener("pointerup", endDrag);
  box.addEventListener("pointercancel", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    if (!zoomed) img.style.transform = "";
  });
  window.addEventListener("blur", () => {
    drag = null;
    dragClickPointer = null;
    if (!zoomed) img.style.transform = "";
  });
  const noSave = (e: Event) => e.preventDefault();
  box.addEventListener("contextmenu", noSave);
  box.addEventListener("dragstart", noSave);
  box.style.userSelect = "none";
  box.style.webkitUserSelect = "none";
  document.addEventListener("click", (e) => {
    // A swipe may have no follow-up click. Only discard one from that pointer.
    if (e.detail > 0 && dragClickPointer !== null
        && (!("pointerId" in e) || e.pointerId === dragClickPointer)) {
      dragClickPointer = null;
      return;
    }
    const t = e.target as HTMLElement;
    const thumb = t.closest<HTMLButtonElement>(".lb__thumb");
    if (thumb) {
      const index = Number(thumb.dataset.index);
      if (index !== at || stage.hidden) show(index);
    } else if (t.closest(".photo-trigger")) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const frame = t.closest(".photo-trigger")?.querySelector<HTMLImageElement>("img[data-full]");
      if (frame) {
        e.preventDefault();
        open(frame);
      }
    } else if (t.closest(".lb__x") || t === box) {
      close();
    } else if (t.closest(".lb__nav--n")) {
      show(at + 1);
    } else if (t.closest(".lb__nav--p")) {
      show(at - 1);
    } else if (t === img || t.closest(".lb__zoom")) {
      zoomed = !zoomed;
      applyZoom();
      if (zoomed) void sharpenZoom();
    }
  });
  document.addEventListener("keydown", (e) => {
    const wallLink = (e.target as HTMLElement | null)?.closest?.<HTMLAnchorElement>('a.photo-trigger');
    if (e.key === " " && wallLink && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) wallLink.click();
      return;
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    const cell = (e.target as HTMLElement | null)?.closest?.('.hstrip__item[role="button"]');
    if (!cell) return;
    e.preventDefault();
    const target = cell.querySelector<HTMLImageElement>(".cell img[data-full]");
    if (!target) return;
    open(target);
  });

  document.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "Tab") {
      const controls = Array.from(box.querySelectorAll<HTMLButtonElement>("button:not([hidden]):not(:disabled)")).filter(button => !button.closest("[hidden]"));
      const first = controls[0]!;
      const last = controls[controls.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }
    if (e.key === "Escape") close();
    if (zoomed && e.shiftKey && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const dx = e.key === "ArrowLeft" ? 30 : e.key === "ArrowRight" ? -30 : 0;
      const dy = e.key === "ArrowUp" ? 30 : e.key === "ArrowDown" ? -30 : 0;
      pan(panX + dx, panY + dy);
      return;
    }
    if (frames.length > 1 && e.key === "ArrowRight") { e.preventDefault(); show(at + 1); }
    if (frames.length > 1 && e.key === "ArrowLeft") { e.preventDefault(); show(at - 1); }
  });
  box.addEventListener("cancel", event => { event.preventDefault(); close(); });
  return close;
}
