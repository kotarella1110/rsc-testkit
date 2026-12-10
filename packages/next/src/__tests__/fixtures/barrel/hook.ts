import { createContext, useContext } from "react";

// Throws under the react-server condition, so the test fails if this module is evaluated on the server side
const HookContext = createContext(null);

export const useHook = () => useContext(HookContext);
