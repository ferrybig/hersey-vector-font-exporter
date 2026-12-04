import { c as useReactCompiler } from 'react/compiler-runtime';

export const useMemoCache = useReactCompiler;

declare module 'react/compiler-runtime' {
	// biome-ignore lint/suspicious/noExplicitAny: React has this hidden by default, but it needs to stay public is react ever wants to support libraries that are precompiled with react compiler-runtime
	export function c(length: number): any[];
}
