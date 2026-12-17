/** Shape returned by the GLiNER ONNX wrapper. */
export interface GlinerEntity {
  readonly entity: string;
  readonly text: string;
  readonly score: number;
}

/** Minimal interface the adapter depends on; implemented by the model loader. */
export interface GlinerWrapper {
  extract(text: string, labels: string[]): Promise<GlinerEntity[]>;
}
