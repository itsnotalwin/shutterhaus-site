/** Keep the document at the cover while the photograph itself scrolls.
 * Native fragment navigation (including Back and direct links) still works.
 * With scripting off, the original fitted cover and regular links remain. */
export function mountHero() {
  const root = document.documentElement;
  const figure = document.querySelector<HTMLElement>('.hero__fig');
  const image = figure?.querySelector('img');
  if (!figure || !image || !window.ResizeObserver || !CSS.supports('width', '1cqw')) return () => {};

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
  figure.style.setProperty('--ratio', String(Number(image.getAttribute('width')) / Number(image.getAttribute('height'))));
  figure.classList.add('is-pan');

  let horizontal = false;
  let locked = false;
  function syncLock() {
    // A very short window or large text may need document scrolling to
    // reach the action. Never trap someone above it.
    const fits = hero.offsetHeight <= innerHeight + 1;
    locked = scrollY <= 0 && fits;
    root.classList.toggle('cover-locked', locked);
  }
  window.addEventListener('scroll', syncLock, { ...options, passive: true });
  window.addEventListener('pageshow', syncLock, options);
  action.addEventListener('click', event => {
    if (action.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      root.classList.remove('cover-locked');
    }
  }, options);

  const syncSlider = () => {
    slider.valueAsNumber = horizontal ? figure.scrollLeft : figure.scrollTop;
    if (figure.classList.contains('hero__fig--windblown')) hero.classList.toggle('has-scrolled', figure.scrollTop > 12);
  };
  const frame = () => {
    syncLock();
    const dx = figure.scrollWidth - figure.clientWidth;
    const dy = figure.scrollHeight - figure.clientHeight;
    const css = getComputedStyle(image);
    const [left, top] = css.objectPosition.split(' ');
    const start = (value: string, range: number) => value.endsWith('%') ? range * parseFloat(value) / 100 : 0;
    horizontal = dx > dy;
    const distance = Math.max(dx, dy);
    slider.hidden = distance < 2;
    slider.max = String(distance);
    slider.classList.toggle('is-vertical', !horizontal);
    slider.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
    // Place the crown just below the top edge. On very wide screens
    // keep the chin in frame even if we need to start closer to the face.
    const crown = parseFloat(css.getPropertyValue('--crown'));
    const chin = parseFloat(css.getPropertyValue('--chin'));
    const headroom = figure.clientHeight > figure.clientWidth ? .14 : .085;
    const y = Number.isFinite(crown)
      ? Math.max(crown * figure.scrollHeight - headroom * figure.clientHeight,
                 chin * figure.scrollHeight - .965 * figure.clientHeight)
      : start(top, dy);
    figure.scrollTo(start(left, dx), y);
    syncSlider();
  };
  const observer = new ResizeObserver(frame);
  window.addEventListener('resize', syncLock, options);
  observer.observe(figure);
  frame();
  figure.addEventListener('scroll', syncSlider, { ...options, passive: true });
  const move = (position: number) => {
    if (horizontal) figure.scrollLeft = position;
    else figure.scrollTop = position;
  };
  slider.addEventListener('input', () => move(slider.valueAsNumber), options);

  // Native scrolling handles touch and trackpads. A vertical mouse wheel
  // should also be useful when only the sides extend beyond the screen.
  hero.addEventListener('wheel', event => {
    if (!locked || !horizontal || figure.scrollHeight > figure.clientHeight ||
        event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? figure.clientWidth : 1;
    figure.scrollLeft += event.deltaY * unit;
  }, { ...options, passive: false });
  window.addEventListener('keydown', event => {
    if (!locked || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        !(event.target === document.body || event.target === figure || event.target === slider ||
          event.target === action || event.target === hero.closest('main'))) return;
    if (event.target !== slider && figure.scrollWidth > figure.clientWidth && figure.scrollHeight > figure.clientHeight &&
        event.key.startsWith('Arrow')) {
      event.preventDefault();
      figure.scrollBy(event.key === 'ArrowRight' ? 48 : event.key === 'ArrowLeft' ? -48 : 0,
                      event.key === 'ArrowDown' ? 48 : event.key === 'ArrowUp' ? -48 : 0);
      return;
    }
    const step = (horizontal ? figure.clientWidth : figure.clientHeight) * .8;
    const keys: Record<string, number> = {
      ArrowUp: -48, ArrowDown: 48, ArrowLeft: -48, ArrowRight: 48,
      PageUp: -step, PageDown: step, ' ': event.shiftKey ? -step : step,
      Home: -Infinity, End: Infinity,
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    move(Math.min(Number(slider.max), Math.max(0, slider.valueAsNumber + keys[event.key])));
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
    controller.abort();
    observer.disconnect();
    slider.remove();
    root.classList.remove('cover-locked');
  };
}
