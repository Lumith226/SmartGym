// Transitional re-exports for the handlers left in bff/ (removed in T83). Auth lives in ../auth (T80).
export {AuthError,problem,readBody,readJson,requireSameOrigin,clientIp} from '../auth/http.js';
export {ACCESS,REFRESH,cookieValue,sessionCookie,identityRequest,loadAuthConfig,serviceToken,gatewaySigner} from '../auth/identity.js';
export {assertionForSession,adminAssertionForSession,profileForSession,invalidateCachedSession,invalidateUserSessionCache} from '../auth/session.js';
