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
        text: 'Packages',
        items: [
          { text: 'core', link: '/api/core/' },
          { text: 'node', link: '/api/node/' },
          { text: 'browser', link: '/api/browser/' },
          { text: 'server', link: '/api/server/' },
          { text: 'cli', link: '/api/cli/' },
          { text: 'visual', link: '/api/visual/' },
          { text: 'extract', link: '/api/extract/' },
        ],
      },
      {
        text: 'v0.1.0',
        items: [
          { text: 'GitHub', link: 'https://github.com/AgentiX-E/entity-resolver' },
          { text: 'npm', link: 'https://www.npmjs.com/org/agentix-e' },
        ],
      },
    ],

    sidebar: {
      '/guide/': [
        {
          text: 'Guides',
          items: [
            { text: 'Getting Started', link: '/guide/getting-started' },
            { text: 'Core Concepts', link: '/guide/core-concepts' },
            { text: 'Storage Backends', link: '/guide/storage-backends' },
            { text: 'Tuning Guide', link: '/guide/tuning' },
            { text: 'FAQ', link: '/guide/faq' },
            { text: 'Entity Extraction', link: '/guide/extract' },
            { text: 'Document Extraction', link: '/guide/document-extraction' },
            { text: 'Gazetteer Linking', link: '/guide/link' },
            { text: 'Production Deployment', link: '/guide/production' },
            { text: 'Scenario: PPRL', link: '/guide/scenario-pprl' },
            { text: 'Scenario: LLM-Assisted', link: '/guide/scenario-llm' },
            { text: 'Migrating from Splink / GoldenMatch', link: '/guide/migration' },
          ],
        },
      ],
      '/api/': [
        {
          text: 'Packages',
          items: [
            { text: 'core — Computation Engine', link: '/api/core/' },
            { text: 'node — Node.js Adapters', link: '/api/node/' },
            { text: 'browser — Browser Adapters', link: '/api/browser/' },
            { text: 'server — HTTP/gRPC/MCP API', link: '/api/server/' },
            { text: 'cli — Command-Line Tool', link: '/api/cli/' },
            { text: 'visual — Visualization', link: '/api/visual/' },
            { text: 'extract — Extraction Engine', link: '/api/extract/' },
          ],
        },
      ],
      '/api/core/': [
        {
          text: '@agentix-e/entity-resolver-core',
          items: [
            { text: 'Overview', link: '/api/core/' },
            { text: 'API Reference', link: '/api/core/reference' },
          ],
        },
      ],
      '/api/node/': [
        {
          text: '@agentix-e/entity-resolver-node',
          items: [
            { text: 'Overview', link: '/api/node/' },
            { text: 'API Reference', link: '/api/node/reference' },
          ],
        },
      ],
      '/api/browser/': [
        {
          text: '@agentix-e/entity-resolver-browser',
          items: [
            { text: 'Overview', link: '/api/browser/' },
            { text: 'API Reference', link: '/api/browser/reference' },
          ],
        },
      ],
      '/api/server/': [
        {
          text: '@agentix-e/entity-resolver-server',
          items: [
            { text: 'Overview', link: '/api/server/' },
            { text: 'API Reference', link: '/api/server/reference' },
          ],
        },
      ],
      '/api/cli/': [
        {
          text: '@agentix-e/entity-resolver-cli',
          items: [
            { text: 'Overview', link: '/api/cli/' },
            { text: 'API Reference', link: '/api/cli/reference' },
          ],
        },
      ],
      '/api/visual/': [
        {
          text: '@agentix-e/entity-resolver-visual',
          items: [
            { text: 'Overview', link: '/api/visual/' },
            { text: 'API Reference', link: '/api/visual/reference' },
          ],
        },
      ],
      '/api/extract/': [
        {
          text: '@agentix-e/entity-resolver-extract',
          items: [
            { text: 'Overview', link: '/api/extract/' },
            { text: 'API Reference', link: '/api/extract/reference' },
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
