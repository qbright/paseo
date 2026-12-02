/** The folder that holds `path`. A root keeps its separator: `C:\\repo` gives `C:\\`, not `C:`. */
export function parentDirectory(path: string): string | null {
  const trimmed = path.replace(/[\\/]+$/u, "");
  // A share root (\\server\share) has no parent folder; `\\server` alone is not a directory.
  if (/^[\\/]{2}[^\\/]+[\\/][^\\/]+$/u.test(trimmed)) return null;
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (index < 0) return null;
  const parent = trimmed.slice(0, index);
  const isRoot = parent === "" || /^[A-Za-z]:$/u.test(parent);
  return isRoot ? trimmed.slice(0, index + 1) : parent;
}

export function joinDirectoryPath(parent: string, name: string): string {
  const separator = parent.includes("\\") && !parent.includes("/") ? "\\" : "/";
  return `${parent.replace(/[\\/]+$/u, "")}${separator}${name}`;
}

/** A traversable filesystem root for an absolute path, or null for `~` and relative paths. */
export function directoryRoot(path: string): string | null {
  const trimmed = path.trim();
  const drive = /^([A-Za-z]:)[\\/]/u.exec(trimmed);
  if (drive?.[1]) return `${drive[1]}\\`;

  const unc = /^([\\/]{2}[^\\/]+[\\/][^\\/]+)/u.exec(trimmed);
  if (unc?.[1]) return unc[1].replace(/\//gu, "\\");

  return trimmed.startsWith("/") ? "/" : null;
}
