import { describe, expect, it } from "vitest";

import type { ProviderSnapshotEntry } from "@getpaseo/protocol/agent-types";
import {
  resolveWorkspaceAdditionalDirectories,
  supportsAdditionalWorkspaceDirectories,
  workspaceCreationAdditionalDirectories,
} from "./additional-directories";

function entry(provider: string, supportsAdditionalDirectories?: boolean): ProviderSnapshotEntry {
  return {
    provider,
    status: "ready",
    enabled: true,
    supportsAdditionalDirectories,
  };
}

describe("additional workspace directories", () => {
  it("uses the selected provider capability, including custom Codex providers", () => {
    const entries = [entry("codex", true), entry("company-codex", true), entry("claude")];

    expect(supportsAdditionalWorkspaceDirectories(entries, "codex")).toBe(true);
    expect(supportsAdditionalWorkspaceDirectories(entries, "company-codex")).toBe(true);
    expect(supportsAdditionalWorkspaceDirectories(entries, "claude")).toBe(false);
    expect(supportsAdditionalWorkspaceDirectories(undefined, "codex")).toBe(false);
  });

  it("omits directories for unsupported providers and terminal launches", () => {
    const directories = ["/workspace/shared"];
    expect(
      workspaceCreationAdditionalDirectories({
        directories,
        isTerminalLaunch: false,
        providerSupportsAdditionalDirectories: true,
      }),
    ).toEqual(directories);
    expect(
      workspaceCreationAdditionalDirectories({
        directories,
        isTerminalLaunch: false,
        providerSupportsAdditionalDirectories: false,
      }),
    ).toEqual([]);
    expect(
      workspaceCreationAdditionalDirectories({
        directories,
        isTerminalLaunch: true,
        providerSupportsAdditionalDirectories: true,
      }),
    ).toEqual([]);
  });

  it("uses project defaults until the user makes a workspace override", () => {
    const projectDefaults = ["/workspace/shared", "/workspace/docs"];
    expect(
      resolveWorkspaceAdditionalDirectories({ projectDefaults, manualOverride: null }),
    ).toEqual(projectDefaults);
    expect(resolveWorkspaceAdditionalDirectories({ projectDefaults, manualOverride: [] })).toEqual(
      [],
    );
    expect(
      resolveWorkspaceAdditionalDirectories({
        projectDefaults,
        manualOverride: ["/workspace/override"],
      }),
    ).toEqual(["/workspace/override"]);
  });
});
