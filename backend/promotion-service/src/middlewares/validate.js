import { ApiError } from '../utils/api-error.js';

export function validate(schema, { partial = false } = {}) {
  return (request, response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      return next(
        new ApiError(
          400,
          'Request validation failed.',
          result.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message
          }))
        )
      );
    }

    // Zod also fills defaults inside partial schemas. An omitted usage count must survive edits.
    request.validatedBody = partial
      ? Object.fromEntries(Object.entries(result.data).filter(([key]) => Object.hasOwn(request.body, key)))
      : result.data;
    if (partial) request.isPartialUpdate = true;
    next();
  };
}
