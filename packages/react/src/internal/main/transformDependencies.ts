import type { DevEnvironment } from "vite";
import { PLUGIN_NAME } from "../shared/constants.ts";
import type { ResolveRecord } from "./cacheStore.ts";

export type TransformInputs = {
  files: string[];
  resolves: ResolveRecord[];
};

// Files and resolutions a transform reads besides the module itself. Vite's module graph does not track them,
// so the transform cache and file invalidation consult this instead
export class TransformDependencies {
  private readonly inputs = new Map<string, TransformInputs>();
  private readonly dependents = new Map<string, Set<string>>();
  private readonly listeners: ((file: string) => void)[] = [];

  begin(id: string) {
    this.forget(id);
    this.inputs.set(id, { files: [], resolves: [] });
  }

  addFile(id: string, file: string) {
    const inputs = this.inputs.get(id);
    if (!inputs || inputs.files.includes(file)) return;
    inputs.files.push(file);
    let ids = this.dependents.get(file);
    if (!ids) this.dependents.set(file, (ids = new Set()));
    ids.add(id);
  }

  addResolve(id: string, record: ResolveRecord) {
    this.inputs.get(id)?.resolves.push(record);
  }

  // A result restored from disk skips the transform, so its inputs are registered from the saved entry
  restore(id: string, inputs: TransformInputs) {
    this.begin(id);
    for (const file of inputs.files) this.addFile(id, file);
    for (const record of inputs.resolves) this.addResolve(id, record);
  }

  of(id: string): TransformInputs {
    return this.inputs.get(id) ?? { files: [], resolves: [] };
  }

  modulesReading(file: string) {
    return [...(this.dependents.get(file) ?? [])];
  }

  onFileChange(listener: (file: string) => void) {
    this.listeners.push(listener);
  }

  // Returns the modules whose transform read the file, which have to be transformed again
  fileChanged(file: string) {
    for (const listener of this.listeners) listener(file);
    return this.modulesReading(file);
  }

  private forget(id: string) {
    for (const file of this.inputs.get(id)?.files ?? []) this.dependents.get(file)?.delete(id);
    this.inputs.delete(id);
  }
}

export const TRANSFORM_DEPENDENCIES_PLUGIN = `${PLUGIN_NAME}:transform-dependencies`;

// Shared through a plugin so the transform cache finds it from the environment alone
export function transformDependencies(environment: DevEnvironment) {
  const plugin = environment.plugins.find(
    (candidate) => candidate.name === TRANSFORM_DEPENDENCIES_PLUGIN,
  );
  return (plugin?.api as { dependencies?: TransformDependencies } | undefined)?.dependencies;
}
