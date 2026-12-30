import { defineConfig } from 'vitepress';

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: 'Entity Resolver',
  description:
    'Entity Resolver for Node.js and Browser — stateless, WASM-accelerated, TypeScript-first',
  lang: 'en-US',

  head: [['link', { rel: 'icon', href: '/favicon.ico' }]],

  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    logo: '/logo.svg',

    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'API Reference', link: '/api/core/' },
      {
        text: 'Entry Points',
        items: [
          { text: 'core', link: '/api/core/' },
          { text: 'node', link: '/api/node/' },
          { text: 'browser', link: '/api/browser/' },
          { text: 'extract', link: '/api/extract/' },
          { text: 'visual', link: '/api/visual/' },
          { text: 'studio', link: '/api/studio/' },
          { text: 'server', link: '/api/server/' },
          { text: 'cli', link: '/api/cli/' },
        ],
      },
      {
        text: 'v1.1.0',
        items: [
          { text: 'GitHub', link: 'https://github.com/AgentiX-E/entity-resolver' },
          { text: 'npm', link: 'https://www.npmjs.com/org/agentix-e' },
        ],
      },
    ],

    sidebar: {
      '/guide/': [
        {
          text: 'Start here',
          items: [
            { text: 'Getting Started', link: '/guide/getting-started' },
            { text: 'Core Concepts', link: '/guide/core-concepts' },
            { text: 'Architecture', link: '/guide/architecture' },
            { text: 'Configuration & Auto-Configure', link: '/guide/configuration' },
            { text: 'Results & Determinism', link: '/guide/results' },
          ],
        },
        {
          text: 'Scenarios',
          items: [
            { text: 'Customer Deduplication', link: '/guide/scenario-dedupe' },
            { text: 'Product Catalogue Linking', link: '/guide/scenario-linkage' },
            { text: 'Gazetteer Linking', link: '/guide/link' },
            { text: 'Entity Extraction', link: '/guide/extract' },
            { text: 'Document Extraction', link: '/guide/document-extraction' },
            { text: 'LLM-Assisted Matching', link: '/guide/scenario-llm' },
            { text: 'PPRL', link: '/guide/scenario-pprl' },
            { text: 'Review Workflow', link: '/guide/review-workflow' },
          ],
        },
        {
          text: 'Operating it',
          items: [
            { text: 'Storage Backends', link: '/guide/storage-backends' },
            { text: 'Tuning Guide', link: '/guide/tuning' },
            { text: 'Production Deployment', link: '/guide/production' },
            { text: 'Security', link: '/guide/security' },
            { text: 'FAQ', link: '/guide/faq' },
          ],
        },
        {
          text: 'Reference',
          items: [
            { text: 'Benchmark Reproduction', link: '/guide/benchmarks' },
            { text: 'Migrating from Splink / GoldenMatch', link: '/guide/migration' },
            { text: 'Contributing', link: '/guide/contributing' },
          ],
        },
      ],
      '/api/': [
        {
          text: 'Entry Points',
          items: [
            { text: 'core — root (@agentix-e/entity-resolver)', link: '/api/core/' },
            { text: 'node — Node.js adapters', link: '/api/node/' },
            { text: 'browser — Browser adapters', link: '/api/browser/' },
            { text: 'extract — Extraction engine', link: '/api/extract/' },
            { text: 'visual — Visualization', link: '/api/visual/' },
            { text: 'studio — Pair review', link: '/api/studio/' },
            { text: 'server — HTTP / MCP API', link: '/api/server/' },
            { text: 'cli — Command-line tool', link: '/api/cli/' },
          ],
        },
      ],
      '/api/core/': [
        {
          text: '@agentix-e/entity-resolver',
          items: [
            { text: 'Overview', link: '/api/core/' },
            { text: 'API Reference', link: '/api/core/reference' },
          ],
        },
      ],
      '/api/node/': [
        {
          text: '@agentix-e/entity-resolver/node',
          items: [
            { text: 'Overview', link: '/api/node/' },
            { text: 'API Reference', link: '/api/node/reference' },
          ],
        },
      ],
      '/api/browser/': [
        {
          text: '@agentix-e/entity-resolver/browser',
          items: [
            { text: 'Overview', link: '/api/browser/' },
            { text: 'API Reference', link: '/api/browser/reference' },
          ],
        },
      ],
      '/api/server/': [
        {
          text: '@agentix-e/entity-resolver/server',
          items: [
            { text: 'Overview', link: '/api/server/' },
            { text: 'API Reference', link: '/api/server/reference' },
          ],
        },
      ],
      '/api/cli/': [
        {
          text: '@agentix-e/entity-resolver/cli',
          items: [
            { text: 'Overview', link: '/api/cli/' },
            { text: 'API Reference', link: '/api/cli/reference' },
          ],
        },
      ],
      '/api/visual/': [
        {
          text: '@agentix-e/entity-resolver/visual',
          items: [
            { text: 'Overview', link: '/api/visual/' },
            { text: 'API Reference', link: '/api/visual/reference' },
          ],
        },
      ],
      '/api/extract/': [
        {
          text: '@agentix-e/entity-resolver/extract',
          items: [
            { text: 'Overview', link: '/api/extract/' },
            { text: 'API Reference', link: '/api/extract/reference' },
          ],
        },
      ],
      '/api/studio/': [
        {
          text: '@agentix-e/entity-resolver/studio',
          items: [
            { text: 'Overview', link: '/api/studio/' },
            { text: 'API Reference', link: '/api/studio/reference' },
          ],
        },
      ],
    },

    socialLinks: [{ icon: 'github', link: 'https://github.com/AgentiX-E/entity-resolver' }],

    search: {
      provider: 'local',
    },

    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2025 Lambertyan — AgentiX-E',
    },

    editLink: {
      pattern: 'https://github.com/AgentiX-E/entity-resolver/edit/master/docs/:path',
      text: 'Edit this page on GitHub',
    },
  },

  // GitHub Pages base
  base: '/entity-resolver/',
});
