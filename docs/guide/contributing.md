# Contributing

The package is developed in one pnpm workspace: the published package under
`packages/entity-resolver` and the Rust sources of the WASM scorers under
`packages/entity-resolver-native`.

## Set up

```bash
git clone https://github.com/AgentiX-E/entity-resolver.git
cd entity-resolver
pnpm install
pnpm build
```

Requirements: Node.js >= 22, pnpm >= 9.15.

## Repository layout

```
packages/
├── entity-resolver/           # the published package (core + subpath entry points)
│   ├── src/                   # engine at the root, one folder per subpath:
│   │                          #   extract/ node/ browser/ visual/ studio/ server/ cli/
│   └── demo/                  # browser demo of the studio entry point
└── entity-resolver-native/    # Rust WASM scorers (source only, built into dist/)
```

Inside `packages/entity-resolver`, each subpath maps to the matching
`src/<name>/index.ts` through the `exports` field of `package.json`; the build
config is `tsconfig.build.json` (tests excluded), and one Vitest run enforces the
95% four-dimension coverage gate across the package.

## Checks

```bash
pnpm ci            # lint + typecheck + test + format
pnpm test          # tests with coverage
pnpm typecheck     # strict type-check only
pnpm lint          # ESLint
pnpm format        # Prettier check
pnpm docs:build    # VitePress site build
```

Every pull request and push to `master` must pass all checks; there are no
`continue-on-error` or `|| true` escapes.

| Check       | Requirement                                                                  |
| ----------- | ---------------------------------------------------------------------------- |
| `lint`      | ESLint zero errors                                                            |
| `typecheck` | `tsc --noEmit` zero errors (strict)                                          |
| `test`      | all tests pass and coverage meets the package threshold (≥95% per dimension) |
| `format`    | Prettier check passes                                                         |

## Style

- All code comments and documentation are written in English.
- TypeScript strict mode with `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`.
- No `any`, no `@ts-ignore`, no `@ts-nocheck`; use `import type` for type-only
  imports.
- Pure functions in the core, with no side effects; interfaces in the core,
  implementations in the `node` / `browser` subpaths.

## Commits

Conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`,
`chore:`), signed with the author name `Lambertyan`.

## License

MIT © Lambertyan
