import "server-only";

import { notFound } from "next/navigation";

type Answer<T> = { status: number; message?: string; data?: T };

/**
 * A shop page's own read: its data, a real 404 when there is no such shop
 * or product (or it is not open to this visitor), and a thrown error when
 * the read itself failed, which the framework answers with a 500 and the
 * error screen (the rule utils/rowOrFailure.ts keeps for listings).
 */
export function answerOrNotFound<T>(answer: Answer<T>, what: string): T {
  if (answer.status === 200 && answer.data != null) return answer.data;
  if (
    answer.status === 400 ||
    answer.status === 403 ||
    answer.status === 404 ||
    answer.status === 200
  ) {
    notFound();
  }
  throw new Error(`${what} read failed (${answer.status})`);
}
