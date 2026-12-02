import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";

import {
  AdditionalDirectoryError,
  normalizeAdditionalWorkspaceDirectories,
} from "./additional-directories.js";

const testRoots: string[] = [];
const directorySymlinkType = process.platform === "win32" ? "junction" : "dir";

function createRoot(): string {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "paseo-additional-directories-")));
  testRoots.push(root);
  return root;
}

afterEach(() => {
  for (const root of testRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test("canonicalizes symlinks and removes duplicate additional directories", async () => {
  const root = createRoot();
  const primary = path.join(root, "primary");
  const shared = path.join(root, "shared");
  const sharedAlias = path.join(root, "shared-alias");
  mkdirSync(primary);
  mkdirSync(shared);
  symlinkSync(shared, sharedAlias, directorySymlinkType);

  await expect(
    normalizeAdditionalWorkspaceDirectories({
      primaryDirectory: primary,
      directories: [sharedAlias, shared, `${shared}${path.sep}`],
    }),
  ).resolves.toEqual([shared]);
});

test("rejects a primary-directory alias", async () => {
  const root = createRoot();
  const primary = path.join(root, "primary");
  const primaryAlias = path.join(root, "primary-alias");
  mkdirSync(primary);
  symlinkSync(primary, primaryAlias, directorySymlinkType);

  await expect(
    normalizeAdditionalWorkspaceDirectories({
      primaryDirectory: primaryAlias,
      directories: [primary],
    }),
  ).rejects.toMatchObject<Partial<AdditionalDirectoryError>>({
    code: "additional_directory_matches_primary",
  });
});

test.each([
  ["empty", "   ", "additional_directory_empty"],
  ["relative", "relative/folder", "additional_directory_not_absolute"],
  ["missing", "missing", "additional_directory_not_found"],
] as const)("rejects %s paths", async (_label, requested, code) => {
  const root = createRoot();
  const primary = path.join(root, "primary");
  const directory =
    code === "additional_directory_not_found" ? path.join(root, requested) : requested;
  mkdirSync(primary);

  await expect(
    normalizeAdditionalWorkspaceDirectories({
      primaryDirectory: primary,
      directories: [directory],
    }),
  ).rejects.toMatchObject({ code });
});

test("rejects files selected as additional directories", async () => {
  const root = createRoot();
  const primary = path.join(root, "primary");
  const file = path.join(root, "notes.txt");
  mkdirSync(primary);
  writeFileSync(file, "not a directory");

  await expect(
    normalizeAdditionalWorkspaceDirectories({ primaryDirectory: primary, directories: [file] }),
  ).rejects.toMatchObject({ code: "additional_directory_not_directory" });
});
