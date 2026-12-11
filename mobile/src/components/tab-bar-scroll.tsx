import { createContext, use, useCallback, useRef, type PropsWithChildren } from "react";
import {
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { EASE_OUT } from "@/theme/motion";

/**
 * Tab pills shrink to icons while you scroll down through content, and come
 * back when you scroll up or return to the top — as in the reference design.
 *
 * One shared value, 0 (labels shown) to 1 (icons only), lives in the tabs
 * layout. Scrolling screens report their offset through `useTabBarScroll`; the
 * pills read the value on the UI thread, so the animation never waits on JS.
 */
const CollapseContext = createContext<SharedValue<number> | null>(null);

/** How far you must move in one direction before the bar reacts (pt). */
const THRESHOLD = 8;
/** Near the top the labels always show. */
const TOP_ZONE = 48;

export function TabBarScrollProvider({ children }: PropsWithChildren) {
  const collapse = useSharedValue(0);
  return <CollapseContext value={collapse}>{children}</CollapseContext>;
}

export function useTabBarCollapse() {
  return use(CollapseContext);
}

/** Animates the bar to shown (0) or icons-only (1). */
export function useSetTabBarCollapsed() {
  const collapse = use(CollapseContext);
  const reduced = useReducedMotion();
  return useCallback(
    (to: 0 | 1) => {
      collapse?.set(withTiming(to, { duration: reduced ? 0 : 240, easing: EASE_OUT }));
    },
    [collapse, reduced],
  );
}

/**
 * Returns a function to call with each scroll offset. Outside the tabs (no
 * provider) it does nothing, so shared lists can always call it.
 */
export function useTabBarScroll() {
  const setCollapsed = useSetTabBarCollapsed();
  const last = useRef(0);
  const state = useRef<0 | 1>(0);

  return useCallback(
    (y: number) => {
      const dy = y - last.current;
      last.current = y;
      let next = state.current;
      if (y < TOP_ZONE) next = 0;
      else if (dy > THRESHOLD) next = 1;
      else if (dy < -THRESHOLD) next = 0;
      if (next !== state.current) {
        state.current = next;
        setCollapsed(next);
      }
    },
    [setCollapsed],
  );
}
