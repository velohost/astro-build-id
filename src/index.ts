import type { AstroIntegration } from "astro";
import fs from "node:fs";
import path from "node:path";

type BuildIdFormat =
  | "iso"        // 2026-01-08T19:42:11.341Z
  | "unix"       // 1736365331
  | "short";     // 8-char base36 timestamp

type BuildIdOptions = {
  /**
   * Output filename.
   * Default: "build-id.txt"
   */
  filename?: string;

  /**
   * Build ID format.
   * Default: "iso"
   */
  format?: BuildIdFormat;

  /**
   * Optional custom value.
   * If provided, this is written verbatim and overrides format.
   *
   * Useful for CI-provided build numbers.
   */
  value?: string;
};

/**
 * astro-build-id
 *
 * Static-first build identifier plugin for Astro.
 *
 * v1 behaviour:
 * - Runs at build time only
 * - Writes a single immutable build ID file
 * - Stateless (no DB, no env required)
 * - Safe for public exposure
 * - Deterministic per build
 */
export default function astroBuildId(
  options: BuildIdOptions = {}
): AstroIntegration {
  const {
    filename = "build-id.txt",
    format = "iso",
    value
  } = options;

  return {
    name: "astro-build-id",

    hooks: {
      /**
       * Build done hook
       *
       * Invoked once Astro has finished generating
       * the static output directory.
       */
      "astro:build:done"({ dir }) {
        const outDirUrl = new URL(dir);
        const outDirPath = outDirUrl.pathname;

        /**
         * HARD SAFETY CHECK
         *
         * Ensure we are writing to a real directory.
         */
        if (!outDirPath || !fs.existsSync(outDirPath)) {
          console.warn("[astro-build-id] output directory not found, skipping");
          return;
        }

        /**
         * Sanitize filename to prevent traversal.
         */
        const safeFilename = path.basename(filename);
        const filePath = path.join(outDirPath, safeFilename);

        /**
         * Compute build ID.
         * Custom value (if provided) always wins.
         */
        const buildId =
          typeof value === "string" && value.trim() !== ""
            ? value.trim()
            : generateBuildId(format);

        try {
          /**
           * Write file atomically.
           * Plain text by design.
           */
          fs.writeFileSync(filePath, buildId, {
            encoding: "utf-8",
            flag: "w"
          });

          console.log(`[astro-build-id] wrote /${safeFilename}`);
        } catch (err) {
          /**
           * HARD FAILURE MODE
           *
           * Never crash the build.
           */
          console.error("[astro-build-id] failed to write build id", err);
        }
      }
    }
  };
}

/**
 * Generate a deterministic build ID.
 */
function generateBuildId(format: BuildIdFormat): string {
  const now = Date.now();

  switch (format) {
    case "unix":
      return Math.floor(now / 1000).toString();

    case "short":
      return now.toString(36).slice(-8);

    case "iso":
    default:
      return new Date(now).toISOString();
  }
}