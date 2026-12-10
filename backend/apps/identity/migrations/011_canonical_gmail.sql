-- Gmail ignores dots, "+tag" and the googlemail.com alias, so one mailbox must be one account.
-- email_normalized now holds that canonical form. A row is rewritten only when no other account
-- would collide with it; colliding rows keep their old value and are left for an admin to merge.
WITH canon AS (
  SELECT id, replace(split_part(split_part(email_normalized,'@',1),'+',1),'.','')||'@gmail.com' AS k
  FROM users WHERE split_part(email_normalized,'@',2) IN ('gmail.com','googlemail.com')
), uniq AS (
  SELECT c.id, c.k FROM canon c
  WHERE length(split_part(c.k,'@',1)) > 0
    AND (SELECT count(*) FROM canon d WHERE d.k=c.k) = 1
    AND NOT EXISTS (SELECT 1 FROM users x WHERE x.email_normalized=c.k AND x.id<>c.id)
)
UPDATE users u SET email_normalized=uniq.k FROM uniq WHERE u.id=uniq.id AND u.email_normalized<>uniq.k;
