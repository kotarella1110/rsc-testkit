import type { Invalidations } from "../shared/protocol.ts";

// Workers keep their local transform results until an invalidation recorded here says otherwise
export class InvalidationLog {
  private version = 0;
  private allInvalidatedAt = 0;
  private readonly invalidatedAt = new Map<string, number>();

  module(id: string | null) {
    this.version++;
    if (id) this.invalidatedAt.set(id, this.version);
  }

  all() {
    this.allInvalidatedAt = ++this.version;
    this.invalidatedAt.clear();
  }

  since(version: number): Invalidations {
    return {
      version: this.version,
      all: this.allInvalidatedAt > version,
      ids: [...this.invalidatedAt].flatMap(([id, at]) => (at > version ? [id] : [])),
    };
  }
}
