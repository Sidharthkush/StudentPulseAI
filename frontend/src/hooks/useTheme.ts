import { createContext, useContext } from "react";
export const Theme = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(Theme);
