/**
 * Products normalisation arm: generic unit and spelling canonicalisation
 * rules applied on the benchmark side before the zero-config pipeline.
 */
import { describe, expect, it } from 'vitest';
import { normalizeProductRecord } from '../lib/products-normalization.js';

describe('normalizeProductRecord', () => {
  it('cleans text: NFKC, HTML tags/entities, non-breaking spaces and runs', () => {
    const out = normalizeProductRecord({
      title: '  WD&nbsp;Red <b>2TB</b>\u00a0 NAS   HDD  ',
      brand: 'ＡＳＵＳ',
    });
    expect(out['title']).toBe('WD Red 2TB NAS HDD');
    expect(out['brand']).toBe('ASUS');
  });

  it('parses scientific, locale and plain numbers into a canonical decimal string', () => {
    expect(normalizeProductRecord({ price: '2.06655E4' })['price']).toBe('20665.5');
    expect(normalizeProductRecord({ price: '1.099,99' })['price']).toBe('1099.99');
    expect(normalizeProductRecord({ price: '1,099.99' })['price']).toBe('1099.99');
    expect(normalizeProductRecord({ price: 'not a price' })['price']).toBe('not a price');
  });

  it('converts HDD/SSD capacities in the terabyte band to GB and folds binary GB', () => {
    expect(normalizeProductRecord({ storage_gb: '6', product_type: 'hdd' })['storage_gb']).toBe(
      '6000',
    );
    expect(normalizeProductRecord({ storage_gb: '500', product_type: 'SSD' })['storage_gb']).toBe(
      '500',
    );
    expect(normalizeProductRecord({ storage_gb: '2048', product_type: 'SSD' })['storage_gb']).toBe(
      '2000',
    );
    // A GPU VRAM figure of 2 GB is not rescaled by the storage rule.
    expect(normalizeProductRecord({ storage_gb: '2', product_type: 'gpu' })['storage_gb']).toBe(
      '2',
    );
  });

  it('folds VRAM written in MB and weights written in kg', () => {
    expect(normalizeProductRecord({ vram_gb: '1024' })['vram_gb']).toBe('1');
    expect(normalizeProductRecord({ weight_g: '0.65' })['weight_g']).toBe('650');
    expect(normalizeProductRecord({ weight_g: '3.134' })['weight_g']).toBe('3.134');
  });

  it('rescales GPU centimetres and drive inches to millimetres', () => {
    const gpu = normalizeProductRecord({
      product_type: 'GPU',
      length_mm: '30',
      width_mm: '15',
      height_mm: '50',
    });
    expect(gpu['length_mm']).toBe('300');
    expect(gpu['width_mm']).toBe('150');
    expect(gpu['height_mm']).toBe('50');
    const drive = normalizeProductRecord({
      product_type: 'HDD',
      height_mm: '1.0',
      width_mm: '101.6',
    });
    expect(drive['height_mm']).toBe('25.4');
    expect(drive['width_mm']).toBe('101.6');
  });

  it('drops bus qualifiers and folds interface family names', () => {
    expect(normalizeProductRecord({ bus_type: 'SATA-6GBPS' })['bus_type']).toBe('SATA');
    expect(normalizeProductRecord({ bus_type: 'SAS 12Gb/s' })['bus_type']).toBe('SAS');
    expect(normalizeProductRecord({ bus_type: 'SATA III 6Gb/s' })['bus_type']).toBe('SATA');
    expect(normalizeProductRecord({ bus_type: 'USB 3.2 Gen 1 (USB 3.0)' })['bus_type']).toBe(
      'USB 3.2 Gen 1',
    );
    expect(normalizeProductRecord({ bus_type: 'PCIe' })['bus_type']).toBe('PCI Express');
    expect(normalizeProductRecord({ bus_type: 'PCI Express 3.0' })['bus_type']).toBe('PCI Express');
  });

  it('unifies inch form factors and unwraps parentheticals', () => {
    expect(normalizeProductRecord({ form_factor: '3.5"' })['form_factor']).toBe('3.5-inch');
    expect(normalizeProductRecord({ form_factor: '2,5' })['form_factor']).toBe('2.5-inch');
    expect(normalizeProductRecord({ form_factor: '2.5P' })['form_factor']).toBe('2.5-inch');
    expect(normalizeProductRecord({ form_factor: '3.5 X 1/3h' })['form_factor']).toBe('3.5-inch');
    expect(normalizeProductRecord({ form_factor: 'M.2 (2280)' })['form_factor']).toBe('M.2 2280');
    expect(normalizeProductRecord({ form_factor: 'Dual-Slot' })['form_factor']).toBe('Dual Slot');
  });

  it('leaves unknown fields and identifiers untouched', () => {
    const input = { id: 'dataset_1_x', custom: '  keep me  ', vram_gb: '' };
    const out = normalizeProductRecord(input);
    expect(out['id']).toBe('dataset_1_x');
    expect(out['custom']).toBe('  keep me  ');
    expect(out['vram_gb']).toBe('');
    expect(out).not.toBe(input);
  });
});
