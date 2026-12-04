import { type Context, createContext, type FC, type ReactNode, useRef } from 'react';
import { buildStore } from './buildStore';
import type { Store } from './types';
import { useMemoCache } from './useMemoCache';

export interface StoreBuilderWithInitialState<T> extends StoreBuilderContext<T> {
	readonly store: Store<T>;
	readonly Provider: FC<{ readonly children: ReactNode; readonly initialState?: T }>;
}

export interface StoreBuilderWithoutInitialState<T> extends StoreBuilderContext<T> {
	readonly store: null;
	readonly Provider: FC<{ readonly children: ReactNode; readonly initialState: T }>;
}

export interface StoreBuilderContext<T> {
	readonly context: Context<Store<T> | null>;
}

export function createStore<T>(name: string): StoreBuilderWithoutInitialState<T>;
export function createStore<T>(name: string, initialState: T): StoreBuilderWithInitialState<T>;
export function createStore<T>(
	name: string,
	...args: [T] | []
): StoreBuilderWithInitialState<T> | StoreBuilderWithoutInitialState<T> {
	let contextValue: Store<T> | null;
	if (args.length === 0) {
		contextValue = null;
	} else {
		contextValue = buildStore(args[0]);
	}
	const context = createContext<Store<T> | null>(contextValue);
	context.displayName = name;
	// biome-ignore lint/correctness/noComponentHookFactories: the store builder runs once per store at module level, never during a render
	function Provider(props: Parameters<StoreBuilderWithoutInitialState<T>['Provider']>[0]) {
		const state = useRef<Store<T> | null>(null);
		let store = state.current;
		if (store === null) {
			const initialState = ('initialState' in props ? props.initialState : args[0]) as T;
			store = state.current = buildStore(initialState);
		}
		const memoList = useMemoCache(2);
		let result: React.ReactNode;
		if (memoList[0] !== props.children) {
			memoList[0] = props.children;
			result = memoList[1] = (
				<context.Provider value={store}>{props.children}</context.Provider>
			);
		} else {
			result = memoList[1];
		}
		return result;
	}
	if (args.length === 0) {
		const result: StoreBuilderWithoutInitialState<T> = {
			context: context,
			Provider,
			store: contextValue as null,
		};
		return result;
	}
	const result: StoreBuilderWithInitialState<T> = {
		context: context,
		Provider: Provider as StoreBuilderWithInitialState<T>['Provider'],
		store: contextValue as Store<T>,
	};
	return result;
}
