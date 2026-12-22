import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// False in the HTML sent by the server, true once this page's JavaScript is running.
// Before that, the browser sends a form by itself and can put its fields, even a password, in the address bar.
export function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
