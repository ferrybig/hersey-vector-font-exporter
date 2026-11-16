import { useEffect, useState } from 'react';

let observer: IntersectionObserver | null = null;
const listeners = new WeakMap<Element, ((isInViewport: boolean) => void)[]>();

function listenObserver(
	element: Element | null,
	callback: (isInViewport: boolean) => void,
): () => void {
	if (element === null) return () => {};
	if (observer === null) {
		observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					const elementListeners = listeners.get(entry.target as Element);
					if (elementListeners) {
						for (const listener of elementListeners) {
							listener(entry.isIntersecting);
						}
					}
				}
			},
			{ threshold: 0.1 },
		);
	}
	let elementListeners = listeners.get(element);
	if (!elementListeners) {
		elementListeners = [];
		listeners.set(element, elementListeners);
	}
	elementListeners.push(callback);
	observer.observe(element);
	return () => {
		const elementListeners = listeners.get(element);
		if (elementListeners) {
			const index = elementListeners.indexOf(callback);
			if (index !== -1) {
				elementListeners.splice(index, 1);
			}
			if (elementListeners.length === 0) {
				listeners.delete(element);
				observer?.unobserve(element);
			}
		}
	};
}

export function useIsInViewport(ref: { readonly current: Element | null }): boolean {
	const [isInViewport, setIsInViewport] = useState(false);

	useEffect(() => listenObserver(ref.current, setIsInViewport), [ref]);

	return isInViewport;
}
