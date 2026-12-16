import { afterEach, describe, expect, it } from 'vitest';
import {
  getOnnxError,
  isOnnxAvailable,
  onnxExtract,
  resetOnnxState,
  setOnnxLoader,
} from '../ner-adapter.js';
import type { GlinerEntity, GlinerWrapper } from '../types.js';

function fakeWrapper(entities: GlinerEntity[], fail = false): GlinerWrapper {
  return {
    extract: () => {
      if (fail) return Promise.reject(new Error('runtime failure'));
      return Promise.resolve(entities);
    },
  };
}

const FIELDS = [
  { name: 'person', type: 'string' },
  { name: 'city', type: 'string' },
];

afterEach(() => {
  setOnnxLoader(null);
  resetOnnxState();
});

describe('onnxExtract', () => {
  it('reports unavailability before initialization', () => {
    expect(isOnnxAvailable()).toBe(false);
    expect(getOnnxError()).toBeNull();
  });

  it('degrades when the loader fails', async () => {
    setOnnxLoader(() => Promise.reject(new Error('no model')));
    const result = await onnxExtract('test text', FIELDS);
    expect(result).toEqual({ values: null, confidence: 0 });
    expect(getOnnxError()).toBe('no model');
    expect(isOnnxAvailable()).toBe(false);
  });

  it('does not retry loading after a failure', async () => {
    let attempts = 0;
    setOnnxLoader(() => {
      attempts++;
      return Promise.reject(new Error('no model'));
    });
    await onnxExtract('a', FIELDS);
    await onnxExtract('b', FIELDS);
    expect(attempts).toBe(1);
  });

  it('wraps non-Error loader rejections', async () => {
    // A loader from user code may reject with a non-Error value.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    setOnnxLoader(() => Promise.reject('string failure'));
    await onnxExtract('a', FIELDS);
    expect(getOnnxError()).toBe('string failure');
  });

  it('maps entities onto declared fields', async () => {
    setOnnxLoader(() =>
      Promise.resolve(
        fakeWrapper([
          { entity: 'person', text: '张三', score: 0.9 },
          { entity: 'city', text: '北京', score: 0.7 },
        ]),
      ),
    );
    const result = await onnxExtract('张三 北京', FIELDS);
    expect(result.values).toEqual({ person: '张三', city: '北京' });
    expect(result.confidence).toBeCloseTo(0.8, 5);
    expect(isOnnxAvailable()).toBe(true);
  });

  it('caps confidence at 0.85', async () => {
    setOnnxLoader(() => Promise.resolve(fakeWrapper([{ entity: 'person', text: 'A', score: 1 }])));
    const result = await onnxExtract('A', FIELDS);
    expect(result.confidence).toBe(0.85);
  });

  it('ignores unknown labels', async () => {
    setOnnxLoader(() =>
      Promise.resolve(fakeWrapper([{ entity: 'phone', text: '123', score: 0.9 }])),
    );
    const result = await onnxExtract('123', FIELDS);
    expect(result.values).toBeNull();
  });

  it('does not let an unknown-label span lower the confidence of an accepted span', async () => {
    setOnnxLoader(() =>
      Promise.resolve(
        fakeWrapper([
          { entity: 'person', text: '张三', score: 0.9 },
          { entity: 'phone', text: '123', score: 0.01 },
        ]),
      ),
    );
    const result = await onnxExtract('张三 123', FIELDS);
    expect(result.values).toEqual({ person: '张三' });
    // Only the accepted 0.9 span counts; the discarded 0.01 span must not dilute it.
    expect(result.confidence).toBeCloseTo(0.85, 5);
  });

  it('does not let a discarded duplicate span lower the confidence', async () => {
    setOnnxLoader(() =>
      Promise.resolve(
        fakeWrapper([
          { entity: 'person', text: '张三', score: 0.9 },
          { entity: 'person', text: '李四', score: 0.01 },
        ]),
      ),
    );
    const result = await onnxExtract('张三 李四', FIELDS);
    expect(result.values).toEqual({ person: '张三' });
    // The second person span is discarded; its score must not enter the average.
    expect(result.confidence).toBeCloseTo(0.85, 5);
  });

  it('reports zero confidence when no span maps to a declared field', async () => {
    setOnnxLoader(() =>
      Promise.resolve(
        fakeWrapper([
          { entity: 'phone', text: '123', score: 0.9 },
          { entity: 'zip', text: '100000', score: 0.8 },
        ]),
      ),
    );
    const result = await onnxExtract('123 100000', FIELDS);
    expect(result.values).toBeNull();
    // An empty extraction must never advertise a high confidence.
    expect(result.confidence).toBe(0);
  });

  it('keeps the first span for duplicate labels', async () => {
    setOnnxLoader(() =>
      Promise.resolve(
        fakeWrapper([
          { entity: 'person', text: '张三', score: 0.9 },
          { entity: 'person', text: '李四', score: 0.8 },
        ]),
      ),
    );
    const result = await onnxExtract('张三 李四', FIELDS);
    expect(result.values).toEqual({ person: '张三' });
  });

  it('returns null for an empty entity list', async () => {
    setOnnxLoader(() => Promise.resolve(fakeWrapper([])));
    const result = await onnxExtract('text', FIELDS);
    expect(result.values).toBeNull();
    expect(result.confidence).toBe(0);
  });

  it('degrades when extraction throws', async () => {
    setOnnxLoader(() => Promise.resolve(fakeWrapper([], true)));
    const result = await onnxExtract('text', FIELDS);
    expect(result).toEqual({ values: null, confidence: 0 });
  });

  it('handles an empty field list', async () => {
    setOnnxLoader(() => Promise.resolve(fakeWrapper([{ entity: 'person', text: 'A', score: 1 }])));
    const result = await onnxExtract('text', []);
    expect(result.values).toBeNull();
  });

  it('reloads after an explicit reset', async () => {
    let attempts = 0;
    setOnnxLoader(() => {
      attempts++;
      return Promise.resolve(fakeWrapper([]));
    });
    await onnxExtract('a', FIELDS);
    await onnxExtract('b', FIELDS);
    expect(attempts).toBe(1);
    resetOnnxState();
    await onnxExtract('c', FIELDS);
    expect(attempts).toBe(2);
  });
});
