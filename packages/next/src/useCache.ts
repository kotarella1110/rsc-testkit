/*!
 * The Flight round trip of the arguments and the result in wrapUseCache follows plugin-rsc's use-cache example,
 * packages/plugin-rsc/examples/use-cache/src/framework/use-cache-runtime.tsx in vitejs/vite-plugin-react:
 *
 * MIT License
 *
 * Copyright (c) 2019-present, Yuxi (Evan) You and Vite contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import {
  createClientTemporaryReferenceSet,
  createFromReadableStream,
  createTemporaryReferenceSet,
  decodeReply,
  encodeReply,
  renderToReadableStream,
} from "@vitejs/plugin-rsc/rsc";
import { AsyncLocalStorage } from "node:async_hooks";
import { runInUseCacheScope } from "./internals/server/useCacheScope.ts";
import { currentRequest, type NextCacheCall } from "./requests.ts";

export type UseCacheFunction = {
  kind: string;
  name: string | undefined;
  location: string;
};

const currentCall = new AsyncLocalStorage<NextCacheCall>();

async function readAll(stream: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

function streamOf(chunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

// The "use cache" transform wraps each cached function with this. Every call runs, as in Next's Draft Mode.
// The arguments and the result go through the same React Flight serialization as in Next.js, so values Next.js
// cannot store fail here too. Values the function only passes through (children, Server Actions) become temporary
// references, as in Next.js, and fail only when the function reads them
export function wrapUseCache<Args extends unknown[], Result>(
  fn: UseCacheFunction,
  run: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return async function cached(this: unknown, ...args: Args) {
    // Nested calls refer to this object before it is filled, so it is filled in place
    const call: NextCacheCall = {
      name: fn.name,
      location: fn.location,
      kind: fn.kind,
      parent: currentCall.getStore(),
      tags: [],
      cacheLife: { stale: undefined, revalidate: 0, expire: 0, explicit: false },
    };
    const clientReferences = createClientTemporaryReferenceSet();
    const serverReferences = createTemporaryReferenceSet();
    const encodedArgs = await encodeReply(args, { temporaryReferences: clientReferences });
    const copiedArgs = (await decodeReply(encodedArgs, {
      temporaryReferences: serverReferences,
    })) as Args;
    // Next.js serializes the result inside the cache scope, so Server Components in the result render there and
    // their cacheTag() and nested "use cache" calls belong to this entry
    const { result: serialized, entry } = await runInUseCacheScope(fn.kind, () =>
      currentCall.run(call, async () => {
        const result = await run.apply(this, copiedArgs);
        let renderError: { error: unknown } | undefined;
        const chunks = await readAll(
          renderToReadableStream(result, {
            environmentName: "Cache",
            temporaryReferences: serverReferences,
            onError(error: unknown) {
              renderError ??= { error };
            },
          }),
        );
        if (renderError) throw renderError.error;
        return chunks;
      }),
    );
    Object.assign(call, entry);
    currentRequest()?.cacheCalls.push(call);
    return createFromReadableStream<Result>(streamOf(serialized), {
      environmentName: "Cache",
      replayConsoleLogs: true,
      temporaryReferences: clientReferences,
    });
  };
}
