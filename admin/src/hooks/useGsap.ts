import {useCallback, useEffect, useLayoutEffect, useRef, type RefObject} from 'react';
import gsap from 'gsap';
import {Flip} from 'gsap/Flip';
import {Draggable} from 'gsap/Draggable';
import {CustomEase} from 'gsap/CustomEase';
import {CustomWiggle} from 'gsap/CustomWiggle';
import {CustomBounce} from 'gsap/CustomBounce';
import {DrawSVGPlugin} from 'gsap/DrawSVGPlugin';

gsap.registerPlugin(Flip, Draggable, CustomEase, CustomWiggle, CustomBounce, DrawSVGPlugin);

const errorWiggleEase = CustomWiggle.create('adminErrorWiggle', {
  wiggles: 6,
  type: 'easeOut',
});

const popBounceEase = CustomBounce.create('adminPopBounce', {
  strength: 0.35,
  squash: 0,
});

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Staggered entrance for cards/grid items */
export function useStaggerReveal(
  containerRef: RefObject<HTMLElement | null>,
  selector: string,
  deps: unknown[] = [],
) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const targets = el.querySelectorAll(selector);
      if (targets.length === 0) return;
      gsap.fromTo(
        targets,
        {opacity: 0, y: 14, scale: 0.97},
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.36,
          stagger: {each: 0.045, from: 'start', grid: 'auto'},
          ease: 'back.out(1.3)',
          clearProps: 'transform',
        },
      );
    }, containerRef);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Performance-safe hover elevation using gsap.quickTo */
export function attachCardHover(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  const moveY = gsap.quickTo(el, 'y', {duration: 0.22, ease: 'power2.out'});
  const onEnter = () => moveY(-3);
  const onLeave = () => moveY(0);
  el.addEventListener('mouseenter', onEnter);
  el.addEventListener('mouseleave', onLeave);
  return () => {
    el.removeEventListener('mouseenter', onEnter);
    el.removeEventListener('mouseleave', onLeave);
  };
}

/** Crisp horizontal wiggle on validation / API error banners using CustomWiggle */
export function wiggleError(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(el, {x: 0}, {x: 8, duration: 0.42, ease: errorWiggleEase, clearProps: 'transform'});
}

/** Subtle celebratory pop using CustomBounce when an action succeeds */
export function bouncePop(el: HTMLElement | null) {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    {scale: 0.92, opacity: 0.6},
    {scale: 1, opacity: 1, duration: 0.45, ease: popBounceEase, clearProps: 'transform'},
  );
}

/** Smooth SVG stroke ring progress powered by GSAP DrawSVGPlugin */
export function useDrawSvgRing(
  shapeRef: RefObject<SVGGeometryElement | null>,
  progressPct: number,
) {
  useEffect(() => {
    const shape = shapeRef.current;
    if (!shape) return;
    const clamped = Math.max(0, Math.min(100, progressPct));
    if (prefersReducedMotion()) {
      gsap.set(shape, {drawSVG: `0% ${clamped}%`});
      return;
    }
    gsap.to(shape, {
      drawSVG: `0% ${clamped}%`,
      duration: 0.45,
      ease: 'power2.out',
    });
  }, [shapeRef, progressPct]);
}

/**
 * GSAP Flip layout transition helper for dynamic lists (beats, craft items, expandable cards).
 * Call captureFlip() right before triggering a React state update; the layout effect animates the delta.
 */
export function useFlipList(
  containerRef: RefObject<HTMLElement | null>,
  itemSelector: string,
  layoutKey: string | number,
) {
  const pendingStateRef = useRef<Flip.FlipState | null>(null);

  const captureFlip = useCallback(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const items = el.querySelectorAll(itemSelector);
    if (items.length > 0) {
      pendingStateRef.current = Flip.getState(items);
    }
  }, [containerRef, itemSelector]);

  useLayoutEffect(() => {
    const state = pendingStateRef.current;
    if (!state) return;
    pendingStateRef.current = null;
    Flip.from(state, {
      duration: 0.28,
      ease: 'power2.out',
      simple: true,
      prune: true,
    });
  }, [layoutKey]);

  return captureFlip;
}

/**
 * Smooth vertical drag-to-reorder powered by GSAP Draggable.
 * Each draggable row needs `data-drag-item` and a grip element with `data-drag-handle`.
 */
export function useDraggableReorder(
  containerRef: RefObject<HTMLElement | null>,
  itemCount: number,
  onReorder: (fromIndex: number, toIndex: number) => void,
  layoutKey?: string,
) {
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || itemCount < 2) return;

    const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-drag-item]'));
    if (rows.length < 2) return;

    const instances: Draggable[] = [];

    rows.forEach((row, fromIndex) => {
      const handle = row.querySelector<HTMLElement>('[data-drag-handle]');
      if (!handle) return;

      const [inst] = Draggable.create(row, {
        type: 'y',
        trigger: handle,
        bounds: container,
        zIndexBoost: true,
        cursor: 'grab',
        activeCursor: 'grabbing',
        onDragStart() {
          if (!prefersReducedMotion()) gsap.to(row, {
            scale: 1.015,
            boxShadow: '0 10px 24px rgba(0, 0, 0, 0.45)',
            duration: 0.14,
            ease: 'power2.out',
          });
        },
        onDragEnd() {
          const rect = row.getBoundingClientRect();
          const draggedCenter = rect.top + rect.height / 2;

          let targetIndex = fromIndex;
          rows.forEach((other, idx) => {
            if (idx === fromIndex) return;
            const oRect = other.getBoundingClientRect();
            const oCenter = oRect.top + oRect.height / 2;
            if (fromIndex < idx && draggedCenter > oCenter) {
              targetIndex = Math.max(targetIndex, idx);
            } else if (fromIndex > idx && draggedCenter < oCenter) {
              targetIndex = Math.min(targetIndex, idx);
            }
          });

          gsap.set(row, {clearProps: 'transform,boxShadow,zIndex'});
          if (targetIndex !== fromIndex) {
            onReorderRef.current(fromIndex, targetIndex);
          }
        },
      });
      if (inst) instances.push(inst);
    });

    return () => {
      instances.forEach((inst) => inst.kill());
    };
  }, [containerRef, itemCount, layoutKey]);
}

/** Smoothly animates a numeric KPI element whenever value changes */
export function useAnimatedNumber(
  elRef: RefObject<HTMLElement | null>,
  targetValue: number,
  formatter: (n: number) => string,
) {
  const prevRef = useRef<number>(0);
  const formatterRef = useRef(formatter);
  formatterRef.current = formatter;

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.textContent = formatterRef.current(targetValue);
      prevRef.current = targetValue;
      return;
    }

    const proxy = {val: prevRef.current};
    const tween = gsap.to(proxy, {
      val: targetValue,
      duration: 0.65,
      ease: 'power2.out',
      onUpdate: () => {
        if (elRef.current) {
          elRef.current.textContent = formatterRef.current(proxy.val);
        }
      },
      onComplete: () => {
        prevRef.current = targetValue;
      },
    });

    return () => {
      tween.kill();
    };
  }, [elRef, targetValue]);
}
