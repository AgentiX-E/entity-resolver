/**
 * Unified TypeDoc API generation script.
 * Runs typedoc for each package and produces Markdown output
 * consumable by VitePress in docs/api/{pkg}/.
 *
 * Usage: pnpm docs:api
 */
import { execSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname!, '../..');

interface PackageEntry {
  name: string;
  dir: string;
  description: string;
}

const PACKAGES: PackageEntry[] = [
  {
    name: 'core',
    dir: 'packages/entity-resolver',
    description: 'Stateless computation engine with WASM acceleration and DI interface contracts.',
  },
  {
    name: 'node',
    dir: 'packages/entity-resolver',
    description:
      'Node.js adapters — DuckDB embedded store, PostgreSQL store with mTLS, pluggable storage resolver.',
  },
  {
    name: 'browser',
    dir: 'packages/entity-resolver',
    description:
      'Browser adapters — durable IndexedDB store, DuckDB WASM with optional OPFS persistence, and storage resolver.',
  },
  {
    name: 'server',
    dir: 'packages/entity-resolver',
    description:
      'Deployable HTTP/MCP API service (stateless by default) with auth, rate limiting, and metrics.',
  },
  {
    name: 'cli',
    dir: 'packages/entity-resolver',
    description:
      'Command-line tool for deduplication, matching, extraction, and diagnostics with TUI renderers.',
  },
  {
    name: 'visual',
    dir: 'packages/entity-resolver',
    description:
      'Framework-agnostic diagnostic components (data API, headless state machines, web components, dashboard).',
  },
  {
    name: 'studio',
    dir: 'packages/entity-resolver',
    description:
      'Interactive pair-review session, state machine, and match chart for human-in-the-loop labeling.',
  },
  {
    name: 'extract',
    dir: 'packages/entity-resolver',
    description:
      'Schema-driven entity extraction from unstructured text — pattern first, ONNX optional, LLM last.',
  },
];

console.log('Generating API documentation...\n');

for (const pkg of PACKAGES) {
  const pkgDir = join(ROOT, pkg.dir);
  const typedocConfig = join(pkgDir, `typedoc.${pkg.name}.json`);
  const outDir = join(ROOT, 'docs', 'api', pkg.name);

  if (!existsSync(typedocConfig)) {
    console.warn(`  ⚠ ${pkg.name}: no typedoc.json found, skipping`);
    continue;
  }

  console.log(`  📦 ${pkg.name}...`);

  try {
    execSync(`npx typedoc --options "${typedocConfig}"`, {
      cwd: pkgDir,
      stdio: 'pipe',
    });
  } catch (error) {
    const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim();
    console.error(`  ✖ ${pkg.name}: typedoc failed${stderr ? `\n${stderr}` : ''}`);
    process.exitCode = 1;
    continue;
  }

  // Verify the generated reference was actually produced
  const referenceFile = join(outDir, 'reference.md');
  if (!existsSync(referenceFile)) {
    console.error(`  ✖ ${pkg.name}: no reference.md generated`);
    process.exitCode = 1;
    continue;
  }

  // The vitepress theme emits an empty sidebar when the project has no
  // sub-modules; navigation is declared explicitly in .vitepress/config.ts.
  rmSync(join(outDir, 'typedoc-sidebar.json'), { force: true });

  console.log(`  ✅ ${pkg.name}`);
}

console.log('\nAPI documentation generated in docs/api/');
