import { useEffect, useEffectEvent, useRef, useState } from "react";

const PICK_UP_AFTER_MS = 450;
const DECIDE_AFTER_PX = 8;
const SWIPE_FROM_PX = 60;
const SLIDE_MS = 200;
const SCROLL_EDGE_PX = 110;

const prefersLessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// What can be dropped on is marked with data-drop: a day, or "remove".
const dropTargetAt = (x, y) => document.elementFromPoint(x, y)?.closest("[data-drop]")?.dataset.drop ?? null;

// The two gestures of the planner: swiping sideways goes to another week, and holding a dish picks it up
// to drag it elsewhere. Every touch turns into one of the two or into ordinary scrolling, never into more.
//
// Put `ref` on what should move along with a swipe. A dish that can be picked up has data-dish="main" or
// "side" and sits in a row with data-drop={day}. While one is being dragged, `drag` is { day, kind, over }.
export function usePlannerGestures({ onSwipe, onDrop }) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(null);
  const swiped = useEffectEvent(onSwipe);
  const dropped = useEffectEvent(onDrop);

  useEffect(() => {
    const element = ref.current;
    let touch = null; // the one going on: { x, y, mode: "undecided" | "swipe" | "drag", … }
    let isSliding = false;

    const slide = (from, to) => element.animate(
      [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
      { duration: prefersLessMotion() ? 0 : SLIDE_MS, easing: "ease-out" },
    ).finished;

    // The old week leaves on one side, the new one comes in from the other.
    async function finishSwipe(distance) {
      element.style.transform = "";
      if (Math.abs(distance) < SWIPE_FROM_PX) {
        slide(distance, 0);
        return;
      }
      const edge = Math.sign(distance) * element.offsetWidth;
      isSliding = true;
      await slide(distance, edge);
      swiped(distance > 0 ? -1 : 1);
      await slide(-edge, 0);
      isSliding = false;
    }

    function pickUp() {
      navigator.vibrate?.(15);
      touch.mode = "drag";
      touch.over = touch.dish.day;
      setDrag({ ...touch.dish, over: touch.over });
      scrollNearEdge();
    }

    function hover() {
      const over = dropTargetAt(touch.lastX, touch.lastY);
      if (over === touch.over) return;
      touch.over = over;
      setDrag({ ...touch.dish, over });
    }

    // The week is taller than a phone, so near an edge the page scrolls along: the nearer, the faster.
    function scrollNearEdge() {
      if (touch?.mode !== "drag") return;
      const upwards = SCROLL_EDGE_PX - touch.lastY;
      const downwards = touch.lastY - (window.innerHeight - SCROLL_EDGE_PX);
      if (touch.over !== "remove" && Math.max(upwards, downwards) > 0) {
        window.scrollBy(0, Math.ceil(Math.max(upwards, downwards) / 12) * (upwards > downwards ? -1 : 1));
        hover();
      }
      requestAnimationFrame(scrollNearEdge);
    }

    function stop() {
      const stopped = touch;
      touch = null;
      clearTimeout(stopped?.timer);
      setDrag(null);
      return stopped;
    }

    function start(event) {
      stop();
      const isElsewhere = event.target.closest("dialog, input"); // like the slider, which moves sideways too
      if (isSliding || isElsewhere || event.touches.length > 1) return;
      const { clientX: x, clientY: y } = event.touches[0];
      touch = { x, y, lastX: x, lastY: y, mode: "undecided" };
      const dish = event.target.closest("[data-dish]");
      if (dish) {
        touch.dish = { day: dish.closest("[data-drop]").dataset.drop, kind: dish.dataset.dish };
        touch.timer = setTimeout(pickUp, PICK_UP_AFTER_MS);
      }
    }

    function move(event) {
      if (!touch) return;
      const { clientX: x, clientY: y } = event.touches[0];
      const [dx, dy] = [x - touch.x, y - touch.y];
      Object.assign(touch, { lastX: x, lastY: y });
      if (touch.mode === "undecided") {
        if (Math.hypot(dx, dy) < DECIDE_AFTER_PX) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
          stop(); // scrolling, which is up to the browser
          return;
        }
        clearTimeout(touch.timer);
        touch.mode = "swipe";
      }
      if (event.cancelable) event.preventDefault(); // the page itself stays put
      if (touch.mode === "swipe") element.style.transform = `translateX(${dx}px)`;
      else hover();
    }

    function end(event) {
      const ended = stop();
      if (ended?.mode === "swipe") finishSwipe(ended.lastX - ended.x);
      if (ended?.mode === "drag") {
        event.preventDefault(); // or letting go would count as a tap
        dropped(ended.dish, ended.over);
      }
    }

    function cancel() {
      const cancelled = stop();
      if (cancelled?.mode === "swipe") {
        element.style.transform = "";
        slide(cancelled.lastX - cancelled.x, 0);
      }
    }

    element.addEventListener("touchstart", start, { passive: true });
    element.addEventListener("touchmove", move, { passive: false });
    element.addEventListener("touchend", end);
    element.addEventListener("touchcancel", cancel);
    return () => {
      stop();
      element.removeEventListener("touchstart", start);
      element.removeEventListener("touchmove", move);
      element.removeEventListener("touchend", end);
      element.removeEventListener("touchcancel", cancel);
    };
  }, []);

  return { ref, drag };
}
