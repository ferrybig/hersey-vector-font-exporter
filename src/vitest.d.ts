import 'vitest';

interface CustomMatchers<R = unknown> {
	toEqualSet<T>(expected: Set<T>): R;
}

declare module 'vitest' {
	interface Assertion<T = unknown> extends CustomMatchers<T> {}
	interface AsymmetricMatchersContaining extends CustomMatchers {}
}
