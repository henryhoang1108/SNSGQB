import { useEffect, useState } from "react";

export function scheduleSearch(value: string, apply: (value: string) => void, delay = 350) {
  const timer = setTimeout(() => apply(value.trim()), delay);
  return () => clearTimeout(timer);
}

export function useDebouncedSearch(value: string) {
  const [term, setTerm] = useState(value.trim());
  useEffect(() => scheduleSearch(value, setTerm), [value]);
  return term;
}
