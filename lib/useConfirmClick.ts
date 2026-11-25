"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Two-click delete: the first click arms it ("Delete?"), the second runs `action`.
 * Disarms by itself after 3 seconds.
 */
export function useConfirmClick(action: () => void, ms = 3000) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<number>();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onClick = useCallback(() => {
    if (armed) {
      window.clearTimeout(timer.current);
      setArmed(false);
      action();
      return;
    }
    setArmed(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setArmed(false), ms);
  }, [armed, action, ms]);

  return { armed, onClick };
}
