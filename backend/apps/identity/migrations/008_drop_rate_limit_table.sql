-- T69: rate limits moved to Redis (shared fixed windows) behind Nginx limit_req at the edge.
-- Rate limits use Redis in production and this shared table when Redis is unavailable.
-- Keep the table so local and integration replicas retain atomic fixed-window behavior.
SELECT 1;
