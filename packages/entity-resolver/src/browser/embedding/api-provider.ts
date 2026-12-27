/**
 * BrowserApiEmbeddingProvider — generic REST-API embedding via fetch().
 *
 * Zero coupling to any provider. Adapters (openAICompatible, vertexAI)
 * are shared with node package via @agentix-e/entity-resolver.
 */
import type { IEmbeddingProvider } from '../../index.js';
import type { ApiEmbeddingConfig } from '../../index.js';
import {
  normalizeMaxInputChars,
  readEmbeddingUsage,
  truncateEmbeddingInput,
} from '../../embedding/adapters.js';

export type { ApiEmbeddingConfig };
export { openAICompatibleAdapter, vertexAIAdapter } from '../../index.js';

export class BrowserApiEmbeddingProvider implements IEmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  private _cfg: ApiEmbeddingConfig;
  private _maxInputChars: number | undefined;
  private _ok = false;

  constructor(cfg: ApiEmbeddingConfig) {
    this.name = cfg.name;
    this.dimensions = cfg.dimensions;
    this._cfg = cfg;
    this._maxInputChars = normalizeMaxInputChars(cfg.maxInputChars);
  }

  initialize(): Promise<void> {
    this._ok = true;
    return Promise.resolve();
  }

  async embed(texts: readonly string[]): Promise<Float32Array[]> {
    if (!this._ok) await this.initialize();
    const out: Float32Array[] = [];
    const maxBatch = this._cfg.maxBatchSize ?? 100;
    const timeout = this._cfg.timeoutMs ?? 30000;

    for (let i = 0; i < texts.length; i += maxBatch) {
      const batch = texts.slice(i, i + maxBatch);
      const bounded =
        this._maxInputChars === undefined
          ? batch
          : batch.map((text) => truncateEmbeddingInput(text, this._maxInputChars!));
      const body = JSON.stringify(this._cfg.buildRequest(bounded));

      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort();
      }, timeout);

      const res = await fetch(this._cfg.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...this._cfg.headers },
        body,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => '')}`);
      const json = (await res.json()) as Record<string, unknown>;
      for (const v of this._cfg.parseResponse(json)) out.push(v);
      const usage = readEmbeddingUsage(json);
      if (usage !== undefined) this._cfg.onUsage?.(usage);
    }

    return out;
  }

  dispose(): Promise<void> {
    this._ok = false;
    return Promise.resolve();
  }
}
