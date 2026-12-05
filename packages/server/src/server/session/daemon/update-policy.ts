export const CUSTOM_UPDATE_ONLY_ENV = "PASEO_CUSTOM_UPDATE_ONLY";

export const CUSTOM_UPDATE_ONLY_ERROR =
  "This daemon uses a locally built Paseo package. Update it with the local release workflow.";

export function isCustomUpdateOnly(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[CUSTOM_UPDATE_ONLY_ENV] === "1";
}

export function supportsDaemonSelfUpdate(input: {
  desktopManaged: boolean;
  env?: NodeJS.ProcessEnv;
}): boolean {
  return !input.desktopManaged && !isCustomUpdateOnly(input.env);
}
