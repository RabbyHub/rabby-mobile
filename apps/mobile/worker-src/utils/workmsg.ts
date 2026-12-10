/// <reference path="../worker-duplex.d.ts" />

export function jsonResponse<T extends WorkerDuplexReceive>(data: T) {
  return JSON.stringify(data);
}
