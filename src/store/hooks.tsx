import { use, useSyncExternalStore } from 'react';
import type { StoreBuilderContext, UseAction, UseReset, UseSelector } from './types';
import { useMemoCache } from './useMemoCache';

// biome-ignore lint/suspicious/noExplicitAny: Generics
export function makeAction<T, Args extends any[]>(
	{ context }: StoreBuilderContext<T>,
	reducer: (state: T, ...args: Args) => T,
): UseAction<T, Args> {
	// biome-ignore lint/correctness/noComponentHookFactories: the store builder runs once per store at module level, never during a render
	function useAction() {
		const memoList = useMemoCache(2);
		const contextValue = use(context);
		if (contextValue === null) throw new Error('Provider missing');
		let callback: (...args: Args) => void;
		if (memoList[0] === contextValue) {
			callback = memoList[1];
		} else {
			memoList[0] = contextValue;
			callback = memoList[1] = (...args: Args) => {
				contextValue.setState((currentState) => reducer(currentState, ...args));
			};
		}
		return callback;
	}
	useAction.reducer = reducer;
	return useAction;
}

function shallowEquals(a: unknown[], b: unknown[]) {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (!Object.is(a[i], b[i])) return false;
	}
	return true;
}

// biome-ignore lint/suspicious/noExplicitAny: Generics
export function makeSelector<T, U, A extends any[]>(
	store: StoreBuilderContext<T>,
	reducer: (state: T, ...args: A) => U,
): UseSelector<T, U, A> {
	const context = store.context;
	// biome-ignore lint/correctness/noComponentHookFactories: the store builder runs once per store at module level, never during a render
	function useSelector(...args: A): U {
		const memoList = useMemoCache(2);
		const state = use(context);
		if (state === null) throw new Error(`Provider missing for ${context.displayName}`);
		let hook: () => U;
		if (memoList[0] === args) {
			hook = memoList[1];
		} else if (shallowEquals(memoList[0], args)) {
			memoList[0] = args;
			hook = memoList[1];
		} else {
			memoList[0] = args;
			hook = memoList[1] = () => reducer(state.getState(), ...args);
		}
		return useSyncExternalStore(state.onUpdate, hook, hook);
	}
	useSelector.reducer = reducer;
	return useSelector;
}

export function makeReset<T>(store: StoreBuilderContext<T>): UseReset {
	// biome-ignore lint/correctness/noComponentHookFactories: the store builder runs once per store at module level, never during a render
	function useReset() {
		const memoList = useMemoCache(2);
		const state = use(store.context);
		if (memoList[0] !== state) {
			memoList[0] = state;
			memoList[1] = () => {
				state?.resetState();
			};
		}
		return memoList[1];
	}
	return useReset;
}
