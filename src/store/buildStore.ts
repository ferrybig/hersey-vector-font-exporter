import type { SetStateAction } from 'react';
import type { Store } from './types';

export function buildStore<T>(initialState: T): Store<T> {
	const listeners = new Set<(state: T) => void>();
	const onUpdate = (listener: (state: T) => void) => {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	};
	let state = initialState;
	let listenerState: 0 | 1 | 2 = 0;
	const getState = () => state;
	const setState = (newStateOrFunction: SetStateAction<T>) => {
		const newState =
			typeof newStateOrFunction === 'function'
				? (newStateOrFunction as (prevState: T) => T)(state)
				: newStateOrFunction;
		if (newState === state) return;
		state = newState;
		if (listenerState === 0) {
			do {
				listenerState = 1;
				for (const listener of listeners) {
					listener(state);
				}
			} while (listenerState !== 1);
			listenerState = 0;
		} else {
			listenerState = 2;
		}
	};
	const resetState = () => {
		setState(initialState);
	};
	return {
		getState,
		setState,
		resetState,
		onUpdate,
	};
}
