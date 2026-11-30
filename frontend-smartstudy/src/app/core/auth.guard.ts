import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { map } from "rxjs";
import { AuthStore } from "./auth.store";

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (!auth.hasValidToken()) {
    // Token ausente o vencido: limpia la sesión local y vuelve a /login.
    auth.clearSession();
    return router.createUrlTree(["/login"]);
  }
  if (auth.user()) return true;
  // Restored JWT alone is not a verified user. Wait for the authoritative profile.
  return auth.restoreSession().pipe(map((user) => (user ? true : router.createUrlTree(["/login"]))));
};
