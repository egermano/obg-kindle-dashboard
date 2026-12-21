declare module "azion:durable_objects" {
  import type { Storage, Env } from "./contracts.ts";
  export class DurableObject {
    constructor(ctx: { storage: Storage }, env: Env);
  }
}
