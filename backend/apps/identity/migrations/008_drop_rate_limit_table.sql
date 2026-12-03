-- T69: rate limits moved to Redis (shared fixed windows) behind Nginx limit_req at the edge.
DROP TABLE IF EXISTS identity_rate_limits;
