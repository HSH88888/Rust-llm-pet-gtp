import { WorkerEntrypoint } from "cloudflare:workers";
import * as exports from "./index_bg.js";

class Entrypoint extends WorkerEntrypoint {}

Entrypoint.prototype.fetch = function fetch (arg) {
  return exports.fetch.call(this, arg, this.env, this.ctx);
}


export default Entrypoint;
export const ContainerStartupOptions = exports.ContainerStartupOptions;
export const MinifyConfig = exports.MinifyConfig;
export const R2Range = exports.R2Range;
export const RoomDO = exports.RoomDO;
export const SaveDO = exports.SaveDO;
