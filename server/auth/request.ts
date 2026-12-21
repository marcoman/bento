import type { IncomingMessage } from 'node:http';
import type { AuthUser } from './types';

type AuthedRequest = IncomingMessage & { bentoUser?: AuthUser };

/** Remember the signed-in user for later middleware. */
export function setRequestUser(req: IncomingMessage, user: AuthUser): void {
  (req as AuthedRequest).bentoUser = user;
}

/** Signed-in user attached by the auth gate, if any. */
export function requestUser(req: IncomingMessage): AuthUser | null {
  return (req as AuthedRequest).bentoUser ?? null;
}
