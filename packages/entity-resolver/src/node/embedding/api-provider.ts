// ApiEmbeddingProvider — generic REST-API embedding via node:http/https.
// Adapters shared with browser via @agentix-e/entity-resolver.
import { request as httpRequest } from 'node:http';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { IEmbeddingProvider } from '../../index.js';
import type { ApiEmbeddingConfig } from '../../index.js';
import {
  normalizeMaxInputChars,
  readEmbeddingUsage,
  truncateEmbeddingInput,
} from '../../embedding/adapters.js';

export type EmbedRequestBuilder = (texts: readonly string[]) => Record<string, unknown>;
export type EmbedResponseParser = (json: Record<string, unknown>) => Float32Array[];
export type { ApiEmbeddingConfig };
export { openAICompatibleAdapter, vertexAIAdapter } from '../../index.js';

/** Collapse a failed response body to a bounded single-line error detail. */
function snippet(body: string): string {
  const text = body.trim().replace(/\s+/g, ' ');
  return text.length > 300 ? `${text.slice(0, 300)}…` : text;
}

export class ApiEmbeddingProvider implements IEmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  private _endpoint: string;
  private _headers: Record<string, string>;
  private _buildReq: EmbedRequestBuilder;
  private _parseResp: EmbedResponseParser;
  private _maxBatch: number;
  private _timeout: number;
  private _onUsage: ApiEmbeddingConfig['onUsage'];
  private _maxInputChars: number | undefined;
  private _ok = false;

  constructor(cfg: ApiEmbeddingConfig) {
    this.name = cfg.name;
    this.dimensions = cfg.dimensions;
    this._endpoint = cfg.endpoint;
    this._headers = { 'Content-Type': 'application/json', ...cfg.headers };
    this._buildReq = cfg.buildRequest;
    this._parseResp = cfg.parseResponse;
    this._maxBatch = cfg.maxBatchSize ?? 100;
    this._timeout = cfg.timeoutMs ?? 30000;
    this._onUsage = cfg.onUsage;
    this._maxInputChars = normalizeMaxInputChars(cfg.maxInputChars);
  }

  initialize(): Promise<void> {
    this._ok = true;
    return Promise.resolve();
  }

  async embed(texts: readonly string[]): Promise<Float32Array[]> {
    if (!this._ok) await this.initialize();
    const out: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += this._maxBatch) {
      const batch = texts.slice(i, i + this._maxBatch);
      const bounded =
        this._maxInputChars === undefined
          ? batch
          : batch.map((text) => truncateEmbeddingInput(text, this._maxInputChars!));
      const body = JSON.stringify(this._buildReq(bounded));
      const json = await this._post(body);
      for (const v of this._parseResp(json)) out.push(v);
      const usage = readEmbeddingUsage(json);
      if (usage !== undefined) this._onUsage?.(usage);
    }
    return out;
  }

  dispose(): Promise<void> {
    this._ok = false;
    return Promise.resolve();
  }

  private _post(body: string): Promise<Record<string, unknown>> {
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const url = new URL(this._endpoint);
      const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
      // A sized body: node's http client otherwise falls back to chunked
      // transfer encoding, which gateways in front of embedding endpoints
      // reject as a malformed request (Zhipu answers HTTP 400 code 1210 for a
      // body that is valid JSON). The byte length, not the string length, is
      // what the header declares.
      const payload = Buffer.from(body, 'utf8');
      const req: ClientRequest = send(
        url,
        {
          method: 'POST',
          headers: { ...this._headers, 'Content-Length': String(payload.length) },
          timeout: this._timeout,
        },
        (res: IncomingMessage) => {
          res.setEncoding('utf8');
          let data = '';
          res.on('data', (chunk: string) => {
            data += chunk;
          });
          res.on('end', () => {
            // A gateway error (`HTTP 401/429`, `{"error": ...}`) is not a
            // schema surprise: without the status the parser only reports the
            // absent `data[]` and the real cause disappears. A response event
            // always carries a status code.
            const status = res.statusCode!;
            if (Math.floor(status / 100) !== 2) {
              reject(new Error(`Embedding API HTTP ${String(status)}: ${snippet(data)}`));
              return;
            }
            try {
              const parsed: unknown = JSON.parse(data);
              if (parsed === null || typeof parsed !== 'object') {
                reject(new Error('Embedding API returned a non-object response body'));
                return;
              }
              resolve(parsed as Record<string, unknown>);
            } catch (err) {
              reject(err instanceof Error ? err : new Error(String(err)));
            }
          });
        },
      );
      req.on('error', (err: Error) => {
        reject(err);
      });
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('API timeout'));
      });
      req.write(payload);
      req.end();
    });
  }
}
