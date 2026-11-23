import type { ErrorRequestHandler } from "express";
import { RequestError } from "../storage/contracts.ts";
import { isRecord } from "../../shared/domain/types.ts";
import { errorKind } from "../errors.ts";
export const handleError: ErrorRequestHandler = (
  err: unknown,
  _req,
  res,
  _next,
) => {
  if (!(err instanceof RequestError))
    console.error("Erreur requête:", errorKind(err));
  res
    .status(
      err instanceof RequestError
        ? err.status
        : isRecord(err) && err.type === "entity.too.large"
          ? 413
          : err instanceof SyntaxError
            ? 400
            : 500,
    )
    .json({
      message:
        err instanceof RequestError
          ? err.message
          : "La demande n’a pas pu être enregistrée. Réessayez ou appelez la boutique.",
    });
};
