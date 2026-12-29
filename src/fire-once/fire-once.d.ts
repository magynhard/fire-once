export type FireOnceType = 'both' | 'start' | 'end' | 'debounce';

export type FireOnceIdentifier = string | symbol;

export interface FireOnceOptions {
  period?: number | undefined;
  type?: FireOnceType | undefined;
  max_wait?: number | undefined;
  on_error?: ((error: unknown) => void) | undefined;
}

export interface FireOnceOnceOptions {
  on_error?: ((error: unknown) => void) | undefined;
}

export interface WrappedFireOnceFunction<
  T extends (...args: any[]) => unknown,
  TId extends FireOnceIdentifier = FireOnceIdentifier
> {
  (this: ThisParameterType<T>, ...args: Parameters<T>): boolean;
  readonly identifier: TId;
  cancel(): boolean;
  flush(): boolean;
  isPending(): boolean;
  isActive(): boolean;
  getRemainingMs(): number;
}

declare class FireOnce {
  private constructor();

  static readonly TYPES: readonly FireOnceType[];

  static getVersion(): string;
  static fire(
    identifier: FireOnceIdentifier,
    func: () => unknown,
    options?: FireOnceOptions | null
  ): boolean;
  static once(
    identifier: FireOnceIdentifier,
    func: () => unknown,
    options?: FireOnceOnceOptions | null
  ): boolean;
  static wrap<T extends (...args: any[]) => unknown>(
    func: T,
    options?: FireOnceOptions | null
  ): WrappedFireOnceFunction<T, symbol>;
  static wrap<T extends (...args: any[]) => unknown>(
    identifier: FireOnceIdentifier,
    func: T,
    options?: FireOnceOptions | null
  ): WrappedFireOnceFunction<T, FireOnceIdentifier>;
  static cancel(identifier: FireOnceIdentifier): boolean;
  static cancelAll(): number;
  static flush(identifier: FireOnceIdentifier): boolean;
  static isPending(identifier: FireOnceIdentifier): boolean;
  static isActive(identifier: FireOnceIdentifier): boolean;
  static getRemainingMs(identifier: FireOnceIdentifier): number;
  static getActiveIdentifiers(): FireOnceIdentifier[];
}

export = FireOnce;
