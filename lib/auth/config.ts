import { getAppConfig } from "@/lib/config/app-config"

export type AuthMode = "disabled" | "local" | "oidc" | "ldap"

export interface SafeAuthConfig {
  mode: AuthMode
  issuerUrlConfigured: boolean
  clientIdConfigured: boolean
  clientSecretKeyRef: string
  jwksUrlConfigured: boolean
  ldapUrlConfigured: boolean
  ldapBaseDnConfigured: boolean
}

export function getSafeAuthConfig(): SafeAuthConfig {
  const rawMode = getAppConfig().auth.mode.trim().toLowerCase()
  const mode: AuthMode =
    rawMode === "local" || rawMode === "oidc" || rawMode === "ldap" ? rawMode : "disabled"

  return {
    mode,
    issuerUrlConfigured: false,
    clientIdConfigured: false,
    clientSecretKeyRef: "OIDC_CLIENT_SECRET",
    jwksUrlConfigured: false,
    ldapUrlConfigured: false,
    ldapBaseDnConfigured: false,
  }
}
