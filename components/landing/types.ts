export type AuthMode = "login" | "signup";
export type OnAuth = (mode: AuthMode) => void;
