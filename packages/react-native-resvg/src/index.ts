import NativeReactNativeResvg from './NativeReactNativeResvg';

type NativeResvg = {
  createConverter(
    serifFamily?: string,
    sansSerifFamily?: string,
    cursiveFamily?: string,
    fantasyFamily?: string,
    monospaceFamily?: string,
  ): number;
  destroyConverter(id: number): void;
  registerFont(id: number, font: ArrayBuffer): void;
  listFonts(id: number): string[];
  convert(
    id: number,
    svg: string,
    scale?: number,
    width?: number,
    height?: number,
    background?: string,
  ): ArrayBuffer;
};

let installed = false;

function nativeResvg(): NativeResvg {
  if (!installed) {
    NativeReactNativeResvg.installRustCrate();
    installed = true;
  }

  const native = (globalThis as unknown as { NativeResvgCpp?: NativeResvg })
    .NativeResvgCpp;
  if (!native) {
    throw new Error('Rabby resvg C++ bridge is not installed');
  }
  return native;
}

export class ResvgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResvgError';
  }
}

export class Converter {
  private readonly id: number;
  private disposed = false;

  constructor(
    serifFamily?: string,
    sansSerifFamily?: string,
    cursiveFamily?: string,
    fantasyFamily?: string,
    monospaceFamily?: string,
  ) {
    this.id = nativeResvg().createConverter(
      serifFamily,
      sansSerifFamily,
      cursiveFamily,
      fantasyFamily,
      monospaceFamily,
    );
  }

  registerFont(font: ArrayBuffer): void {
    this.assertAlive();
    nativeResvg().registerFont(this.id, font);
  }

  listFonts(): string[] {
    this.assertAlive();
    return nativeResvg().listFonts(this.id);
  }

  convert(
    svg: string,
    scale?: number,
    width?: number,
    height?: number,
    background?: string,
  ): ArrayBuffer {
    this.assertAlive();
    return nativeResvg().convert(
      this.id,
      svg,
      scale,
      width,
      height,
      background,
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    nativeResvg().destroyConverter(this.id);
  }

  private assertAlive(): void {
    if (this.disposed) {
      throw new ResvgError('Converter has been disposed');
    }
  }
}
