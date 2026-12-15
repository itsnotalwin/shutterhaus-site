// Landmarks are fractions of the uncropped files. The eye line and outer
// corners keep the face composed at both ends of the travel.
const portraits = new Map([
  ['heroes/img-0308.jpg', { crown: 0,    chin: .683, eyes: .35, left: .33, right: .53 }],
  ['heroes/img-0009.jpg', { crown: .28,  chin: .51,  eyes: .39, left: .39, right: .50 }],
  ['heroes/img-0043.jpg', { crown: .24,  chin: .629, eyes: .45, left: .44, right: .65 }],
  ['heroes/img-0482.jpg', { crown: .354, chin: .557, eyes: .46, left: .43, right: .53 }],
]);

// Share the rendered scale with the responsive image sizes in the HTML.
export function portraitScale(src: string) {
  const portrait = portraits.get(src);
  return portrait ? Math.max(1, .89 / (1 - portrait.crown)) : 1;
}

function framePortrait(figure: HTMLElement, image: HTMLImageElement) {
  const src = image.getAttribute('src')!;
  const pose = portraits.get(src);
  const w = figure.clientWidth, h = figure.clientHeight;
  const ratio = Number(image.getAttribute('width')) / Number(image.getAttribute('height'));
  const height = Math.max(h * portraitScale(src), w / ratio);
  const width = height * ratio;
  const [x, y] = getComputedStyle(image).objectPosition.split(' ').map(parseFloat);
  const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));
  const overflowX = Math.round(width - w), overflowY = Math.round(height - h);
  const startX = Math.round(overflowX * x / 100);
  let top = 0, bottom = overflowY, left = 0, right = overflowX;
  if (pose) {
    // Start at the approved crop. Don't scroll back into empty sky or
    // let the eyes pass behind the navigation at the lower stop.
    const clearance = Math.max(.17 * h, (document.querySelector<HTMLElement>('.site-header')?.offsetHeight ?? 0) + 16);
    top = clamp(Math.round(Math.max(
      pose.crown * height - (h > w ? .14 : .085) * h,
      pose.chin * height - .965 * h,
    )), overflowY);
    bottom = Math.max(top, Math.min(overflowY, Math.round(pose.eyes * height - clearance)));

    // Tight close-ups have less space to either side than street portraits.
    const inset = clamp((w - (pose.right - pose.left) * width) / 4, .19 * w);
    left = Math.min(startX, Math.max(0, Math.round(pose.right * width + inset - w)));
    right = Math.max(startX, Math.min(overflowX, Math.round(pose.left * width - inset)));
  }
  // Keep one purposeful axis. A few pixels of travel don't need a control.
  const horizontal = right - left > bottom - top;
  const range = horizontal ? right - left : bottom - top;
  const distance = range >= 24 ? range : 0;
  const startY = pose ? top : Math.round(overflowY * y / 100);
  const offsetX = horizontal && distance ? left : startX;
  const offsetY = !horizontal && distance ? top : startY;
  const px = (name: string, value: number) => figure.style.setProperty(name, value + 'px');
  px('--photo-width', width);
  px('--photo-height', height);
  px('--photo-left', -offsetX);
  px('--photo-top', -offsetY);
  px('--pan-x', horizontal ? distance : 0);
  px('--pan-y', horizontal ? 0 : distance);
  figure.scrollTo(startX - offsetX, startY - offsetY);
  return { horizontal, distance };
}

/** Smooth discrete steps on the existing scroll surface. Keep subpixel
 * position between frames, even in browsers that round scrollTop. */
function panMotion(figure: HTMLElement) {
  type Axis = 'scrollTop' | 'scrollLeft';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let axis: Axis = 'scrollTop';
  let position = 0, target = 0, velocity = 0, previous = 0;
  let pending = 0;

  const stop = () => {
    cancelAnimationFrame(pending);
    pending = 0;
  };
  const tick = (now: number) => {
    // Exact critically damped spring step. The same travel time at 60
    // and 120 Hz, with no overshoot or restarting on each wheel notch.
    const dt = Math.min(34, Math.max(0, now - previous)) / 1000;
    previous = now;
    const rate = 21;
    const decay = Math.exp(-rate * dt);
    const gap = position - target;
    const slope = velocity + rate * gap;
    position = target + (gap + slope * dt) * decay;
    velocity = (velocity - rate * slope * dt) * decay;
    if (reduced.matches || Math.abs(position - target) < .5) {
      figure[axis] = target;
      pending = 0;
      return;
    }
    figure[axis] = position;
    pending = requestAnimationFrame(tick);
  };
  const step = (direction: Axis, delta: number, limit: number) => {
    // On reversal, move from the visible position, dropping any queued travel.
    if (!pending || axis !== direction || delta * (target - position) < 0) {
      stop();
      axis = direction;
      position = target = figure[axis];
      velocity = 0;
      previous = performance.now();
    }
    target = Math.max(0, Math.min(limit, target + delta));
    if (reduced.matches) {
      stop();
      figure[axis] = target;
    } else if (!pending && target !== position) {
      pending = requestAnimationFrame(tick);
    }
  };
  return { step, stop };
}

/** Keep the document at the cover while the photograph itself scrolls.
 * Native fragment navigation (including Back and direct links) still works.
 * With scripting off, the original fitted cover and regular links remain. */
export function mountHero() {
  const root = document.documentElement;
  const figure = document.querySelector<HTMLElement>('.hero__fig');
  const image = figure?.querySelector('img');
  if (!figure || !image || !window.ResizeObserver || !CSS.supports('overflow', 'clip')) return () => {};

  const controller = new AbortController();
  const options = { signal: controller.signal };
  const hero = figure.parentElement!;
  const action = hero.querySelector<HTMLAnchorElement>('.hero__explore')!;
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'hero__position';
  slider.setAttribute('aria-label', 'Pan photograph');
  hero.append(slider);
  figure.tabIndex = -1; // One keyboard stop for the photo, on the slider.
  figure.classList.add('is-pan');

  const motion = panMotion(figure);
  let distance = 0;
  let horizontal = false;
  let locked = false;
  function syncLock() {
    // A very short window or large text may need document scrolling to
    // reach the action. Never trap someone above it.
    const fits = hero.offsetHeight <= innerHeight + 1;
    if (locked && (scrollY > 0 || !fits)) motion.stop();
    locked = scrollY <= 0 && fits;
    root.classList.toggle('cover-locked', locked);
  }
  window.addEventListener('scroll', syncLock, { ...options, passive: true });
  window.addEventListener('pageshow', syncLock, options);
  action.addEventListener('click', event => {
    if (action.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      motion.stop();
      root.classList.remove('cover-locked');
    }
  }, options);

  const syncSlider = () => {
    slider.valueAsNumber = horizontal ? figure.scrollLeft : figure.scrollTop;
  };
  const frame = () => {
    syncLock();
    motion.stop();
    ({ horizontal, distance } = framePortrait(figure, image));
    slider.hidden = !distance;
    slider.max = String(distance);
    slider.classList.toggle('is-vertical', !horizontal);
    slider.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
    syncSlider();
  };
  const observer = new ResizeObserver(frame);
  window.addEventListener('resize', syncLock, options);
  observer.observe(figure);
  frame();
  figure.addEventListener('scroll', syncSlider, { ...options, passive: true });
  // Direct input always takes control of the photograph immediately.
  hero.addEventListener('pointerdown', motion.stop, { ...options, capture: true });
  slider.addEventListener('input', () => {
    motion.stop();
    figure[horizontal ? 'scrollLeft' : 'scrollTop'] = slider.valueAsNumber;
  }, options);

  // WheelEvent has no device identifier. Leave fine and diagonal trackpad
  // gestures native, including their momentum. On a landscape photo that
  // only overflows sideways, map vertical wheel travel to the horizontal axis.
  hero.addEventListener('wheel', event => {
    if (!locked || slider.hidden || event.defaultPrevented || !event.cancelable ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const { deltaMode, deltaX, deltaY } = event;
    const sideways = horizontal && Math.abs(deltaY) > Math.abs(deltaX);
    const delta = horizontal && !sideways ? deltaX : deltaY;
    if (!delta) return;
    if ((deltaX && deltaY) || (!deltaMode && (Math.abs(delta) < 40 || !Number.isInteger(delta)))) {
      motion.stop();
      if (sideways) {
        event.preventDefault();
        figure.scrollLeft += deltaY;
      }
      return;
    }
    event.preventDefault();
    const page = horizontal ? figure.clientWidth : figure.clientHeight;
    const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? page : 1;
    motion.step(horizontal ? 'scrollLeft' : 'scrollTop', delta * unit, distance);
  }, { ...options, passive: false });
  window.addEventListener('keydown', event => {
    if (!locked || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        !(event.target === document.body || event.target === figure || event.target === slider ||
          event.target === action || event.target === hero.closest('main'))) return;
    const step = (horizontal ? figure.clientWidth : figure.clientHeight) * .8;
    const keys: Record<string, number> = {
      ArrowUp: -48, ArrowDown: 48, ArrowLeft: -48, ArrowRight: 48,
      PageUp: -step, PageDown: step, ' ': event.shiftKey ? -step : step,
      Home: -Infinity, End: Infinity,
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    motion.step(horizontal ? 'scrollLeft' : 'scrollTop', keys[event.key], distance);
  }, options);

  let startX = 0, startY = 0;
  figure.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || slider.hidden) return;
    startX = figure.scrollLeft + event.clientX;
    startY = figure.scrollTop + event.clientY;
    figure.setPointerCapture(event.pointerId);
  }, options);
  figure.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && figure.hasPointerCapture(event.pointerId)) {
      figure.scrollTo(startX - event.clientX, startY - event.clientY);
    }
  }, options);
  return () => {
    motion.stop();
    controller.abort();
    observer.disconnect();
    slider.remove();
    root.classList.remove('cover-locked');
  };
}
