import { realpath, stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";

import { areEquivalentPaths, expandTilde } from "../../../utils/path.js";

export type AdditionalDirectoryErrorCode =
  | "additional_directory_empty"
  | "additional_directory_not_absolute"
  | "additional_directory_not_found"
  | "additional_directory_not_directory"
  | "additional_directory_matches_primary";

export class AdditionalDirectoryError extends Error {
  constructor(
    readonly code: AdditionalDirectoryErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "AdditionalDirectoryError";
  }
}

/**
 * Resolve selected workspace roots once at the daemon boundary. Existing symlinks
 * collapse to their real path, duplicate aliases disappear, and failures remain
 * explicit instead of producing a workspace that silently lacks a directory.
 */
export async function normalizeAdditionalWorkspaceDirectories(input: {
  directories: readonly string[];
  primaryDirectory?: string;
}): Promise<string[]> {
  if (input.directories.length === 0) return [];

  const primary = input.primaryDirectory
    ? await realpath(resolve(expandTilde(input.primaryDirectory)))
    : null;
  const normalized: string[] = [];

  for (const rawDirectory of input.directories) {
    const expanded = expandTilde(rawDirectory.trim());
    if (!expanded) {
      throw new AdditionalDirectoryError(
        "additional_directory_empty",
        "Additional directory cannot be empty",
      );
    }
    if (!isAbsolute(expanded)) {
      throw new AdditionalDirectoryError(
        "additional_directory_not_absolute",
        `Additional directory must be absolute: ${rawDirectory}`,
      );
    }

    const requested = resolve(expanded);
    let info: Awaited<ReturnType<typeof stat>>;
    try {
      info = await stat(requested);
    } catch (error) {
      if (isNodeError(error, "ENOENT")) {
        throw new AdditionalDirectoryError(
          "additional_directory_not_found",
          `Additional directory not found: ${requested}`,
          { cause: error },
        );
      }
      throw error;
    }
    if (!info.isDirectory()) {
      throw new AdditionalDirectoryError(
        "additional_directory_not_directory",
        `Additional path is not a directory: ${requested}`,
      );
    }

    let canonical: string;
    try {
      canonical = await realpath(requested);
    } catch (error) {
      throw new AdditionalDirectoryError(
        "additional_directory_not_found",
        `Additional directory is not accessible: ${requested}`,
        { cause: error },
      );
    }
    if (primary && areEquivalentPaths(primary, canonical)) {
      throw new AdditionalDirectoryError(
        "additional_directory_matches_primary",
        "A workspace cannot list its main directory as an additional directory",
      );
    }
    if (normalized.some((directory) => areEquivalentPaths(directory, canonical))) {
      continue;
    }
    normalized.push(canonical);
  }

  return normalized;
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}
