"use client";

import { useState } from "react";
import Landing from "./Landing";
import Login, { type LoginMode } from "./Login";

/** Signed-out `/`: the landing page, or Log in / Create account in place (the URL stays `/`). */
export default function HomeGate() {
  const [auth, setAuth] = useState<LoginMode | null>(null);
  const [loaderShown, setLoaderShown] = useState(false);

  if (auth) return <Login initialMode={auth} onBack={() => setAuth(null)} />;

  return <Landing showLoader={!loaderShown} onLoaderDone={() => setLoaderShown(true)} onAuth={setAuth} />;
}
