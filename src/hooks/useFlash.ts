// A short-lived "Saved ✓" message: flash() shows it, it hides itself after a moment
import { useEffect, useRef, useState } from "react";

export default function useFlash(duration = 2000): [boolean, () => void] {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Stop the timer if the component goes away
  useEffect(() => () => clearTimeout(timer.current), []);

  function flash() {
    setVisible(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setVisible(false), duration);
  }

  return [visible, flash];
}
