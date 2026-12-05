import type { AgentProvider, ProviderSnapshotEntry } from "@getpaseo/protocol/agent-types";

export function supportsAdditionalWorkspaceDirectories(
  entries: readonly ProviderSnapshotEntry[] | undefined,
  provider: AgentProvider | null | undefined,
): boolean {
  if (!provider) return false;
  return (
    entries?.some(
      (entry) => entry.provider === provider && entry.supportsAdditionalDirectories === true,
    ) === true
  );
}

export function workspaceCreationAdditionalDirectories(input: {
  directories: readonly string[];
  isTerminalLaunch: boolean;
  providerSupportsAdditionalDirectories: boolean;
}): string[] {
  if (input.isTerminalLaunch || !input.providerSupportsAdditionalDirectories) return [];
  return [...input.directories];
}

export function resolveWorkspaceAdditionalDirectories(input: {
  projectDefaults: readonly string[];
  manualOverride: readonly string[] | null;
}): string[] {
  return [...(input.manualOverride ?? input.projectDefaults)];
}
