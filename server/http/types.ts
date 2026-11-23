import type { Request } from "express";
export type ApiRequest = Request<Record<string, string>, unknown, unknown>;
