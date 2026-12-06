"""Generate guarded SQL for exact synthetic receipt identities; never connects to a database.

Review the generated SQL and execute only against the same beta deployment after
the approved acceptance run. Active uploaded media blocks database cleanup.
"""
import argparse
import json
from pathlib import Path
import re


def cleanup_sql(receipt):
    if receipt.get('baseUrl') != 'https://35-244-31-192.sslip.io':
        raise ValueError('Unexpected receipt host')
    accounts = receipt.get('accounts', [])
    if not 1 <= len(accounts) <= 3:
        raise ValueError('Expected one to three exact fixture identities')
    if any(type(a.get('id')) is not int or a['id'] <= 5 or not re.fullmatch(r'release05[a-f0-9]{10}', a.get('username', '')) for a in accounts):
        raise ValueError('Invalid synthetic identity')
    if len({a['id'] for a in accounts}) != len(accounts) or len({a['username'] for a in accounts}) != len(accounts):
        raise ValueError('Duplicate identity')
    ids = ','.join(str(a['id']) for a in accounts)
    exact = ' OR '.join(f"(id={a['id']} AND username='{a['username']}' AND role='USER')" for a in accounts)
    guard = f"""BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $$ BEGIN
 IF (SELECT count(*) FROM users WHERE {exact}) <> {len(accounts)} THEN RAISE EXCEPTION 'Fixture identity mismatch'; END IF;
 IF EXISTS (SELECT 1 FROM relationships WHERE (owner_user_id IN ({ids}) AND related_user_id NOT IN ({ids})) OR (related_user_id IN ({ids}) AND owner_user_id NOT IN ({ids}))) THEN RAISE EXCEPTION 'Non-fixture relationship participant'; END IF;
 IF EXISTS (SELECT 1 FROM circle_members m JOIN circles c ON c.id=m.circle_id WHERE c.owner_user_id IN ({ids}) AND m.user_id NOT IN ({ids})) THEN RAISE EXCEPTION 'Non-fixture circle member'; END IF;
 IF EXISTS (SELECT 1 FROM circle_posts p JOIN circles c ON c.id=p.circle_id WHERE c.owner_user_id IN ({ids}) AND p.author_user_id NOT IN ({ids})) THEN RAISE EXCEPTION 'Non-fixture circle author'; END IF;
 IF EXISTS (SELECT 1 FROM direct_messages WHERE (sender_user_id IN ({ids}) AND recipient_user_id NOT IN ({ids})) OR (recipient_user_id IN ({ids}) AND sender_user_id NOT IN ({ids}))) THEN RAISE EXCEPTION 'Non-fixture direct participant'; END IF;
 IF EXISTS (SELECT 1 FROM media_assets WHERE owner_user_id IN ({ids}) AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Delete uploaded media through API first'; END IF;
END $$;
DELETE FROM chat_message_expiry WHERE (kind='DIRECT' AND message_id IN (SELECT id FROM direct_messages WHERE sender_user_id IN ({ids}) OR recipient_user_id IN ({ids}))) OR (kind='CIRCLE' AND message_id IN (SELECT p.id FROM circle_posts p JOIN circles c ON c.id=p.circle_id WHERE c.owner_user_id IN ({ids})));
DELETE FROM chat_message_retention WHERE (kind='DIRECT' AND (first_id IN ({ids}) OR second_id IN ({ids}))) OR (kind='CIRCLE' AND first_id IN (SELECT id FROM circles WHERE owner_user_id IN ({ids})));
DELETE FROM direct_messages WHERE sender_user_id IN ({ids}) AND recipient_user_id IN ({ids});
DELETE FROM circles WHERE owner_user_id IN ({ids});
DELETE FROM auth_tokens WHERE user_id IN ({ids});
DELETE FROM users WHERE {exact};
COMMIT;
SELECT count(*) AS remaining_fixture_accounts FROM users WHERE {exact};
"""
    return guard


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('receipt', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Output exists; inspect before replacing')
    args.output.write_text(cleanup_sql(json.loads(args.receipt.read_text(encoding='utf-8'))), encoding='utf-8')
    print('Guarded cleanup SQL prepared; no database changes performed')
