import type { Context, SetStateAction } from 'react';

export interface Store<T> {
	getState: () => T;
	setState: (newStateOrFunction: SetStateAction<T>) => void;
	resetState: () => void;
	onUpdate: (listener: (state: T) => void) => () => void;
}

export interface StoreBuilderContext<T> {
	readonly context: Context<Store<T> | null>;
}

// biome-ignore lint/suspicious/noExplicitAny: Generics
export interface UseAction<T, A extends any[]> {
	(): (...args: A) => void;
	reducer: (state: T, ...args: A) => T;
}

// biome-ignore lint/suspicious/noExplicitAny: Generics
export interface UseSelector<T, U, Args extends any[]> {
	(...args: Args): U;
	reducer: (state: T, ...args: Args) => U;
}

export type UseReset = () => () => void;
