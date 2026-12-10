import mongoose from 'mongoose';

interface MongoLikeError {
  code?: number;
  errorLabels?: string[];
  hasErrorLabel?: (label: string) => boolean;
}

function hasMongoLabel(err: unknown, label: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const mongoErr = err as MongoLikeError;
  if (typeof mongoErr.hasErrorLabel === 'function' && mongoErr.hasErrorLabel(label)) {
    return true;
  }
  return Array.isArray(mongoErr.errorLabels) && mongoErr.errorLabels.includes(label);
}

/**
 * Returns true when MongoDB reports an ambiguous commit outcome.
 * Callers MUST NOT blindly re-run the entire transaction callback for this error,
 * because the earlier transaction may have already committed on the server.
 */
export function isUnknownTransactionCommitResult(err: unknown): boolean {
  return hasMongoLabel(err, 'UnknownTransactionCommitResult');
}

/**
 * Returns true ONLY for transient transaction errors where the transaction was
 * guaranteed not to have committed (e.g., WriteConflict / TransientTransactionError).
 * Explicitly returns false for UnknownTransactionCommitResult.
 */
export function isRetryableTransientTransactionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (isUnknownTransactionCommitResult(err)) return false;
  const mongoErr = err as MongoLikeError;
  return mongoErr.code === 112 || hasMongoLabel(err, 'TransientTransactionError');
}

export interface TransactionOptions {
  maxRetries?: number;
  baseDelayMs?: number;
}

/**
 * Executes a callback inside a MongoDB replica-set transaction using the driver's
 * `session.withTransaction` (which natively handles commit retries on
 * UnknownTransactionCommitResult without re-executing the callback).
 *
 * Outer retries occur ONLY for retryable transient transaction errors
 * (WriteConflict / TransientTransactionError), never for UnknownTransactionCommitResult.
 */
export async function runInTransaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 5;
  const baseDelayMs = options.baseDelayMs ?? 25;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(
        async () => {
          result = await fn(session);
        },
        {
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        },
      );
      return result;
    } catch (err) {
      lastError = err;
      if (isRetryableTransientTransactionError(err) && attempt < maxRetries) {
        const delayMs = baseDelayMs * attempt;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  throw lastError;
}
