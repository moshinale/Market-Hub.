import { useEffect, useState } from "react";

// Returns the value only after it has stopped changing, so typing does not send a request per letter.
export function useDebounced<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timeout);
  }, [value, delay]);
  return settled;
}
